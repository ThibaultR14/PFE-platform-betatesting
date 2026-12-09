import { createPrismaClient, type AssignmentStatus, type TesterStatus } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { upsertOwner } from "./owner";
import { getCampaignProgress } from "./progress";
import { remindTesterNow } from "./reminders";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];
const now = new Date();
const HOUR_MS = 60 * 60 * 1000;

async function owner() {
  const o = await upsertOwner({
    discordId: `8${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(o.id);
  return o;
}

/**
 * Campagne lancée, un micro-test envoyé il y a 2 h au testeur (relance 1 pas encore due : la
 * relance manuelle n'attend pas les délais).
 */
async function setup(
  options: {
    campaignStatus?: "ACTIVE" | "PAUSED";
    testerStatus?: TesterStatus;
    assignmentStatus?: AssignmentStatus;
    reminderCount?: number;
  } = {},
) {
  const o = await owner();
  const campaign = await createCampaign(o.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { status: options.campaignStatus ?? "ACTIVE" },
  });
  const microTest = await prisma.microTest.create({
    data: { campaignId: campaign.id, position: 0, title: "Inscription", estimatedMinutes: 5 },
  });
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: `9${Date.now()}${Math.random()}`,
      displayName: "Bob",
      source: "INVITE_LINK",
      status: options.testerStatus ?? "ACTIVE",
      consentAt: now,
    },
  });
  const sentAt = new Date(now.getTime() - 2 * HOUR_MS);
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: microTest.id,
      scheduledAt: sentAt,
      status: options.assignmentStatus ?? "SENT",
      sentAt,
      reminderCount: options.reminderCount ?? 0,
    },
  });
  return { owner: o, campaign, tester, assignment };
}

function recordingJobs() {
  const sent: { name: string; data: object; key: string | undefined }[] = [];
  const jobs: JobSender = {
    async send(name, data, options) {
      sent.push({ name, data, key: options.singletonKey });
      return "id";
    },
  };
  return { jobs, sent };
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("relancer maintenant", () => {
  it("place la relance 1 tout de suite, avec la clé du scheduler", async () => {
    const s = await setup();
    const { jobs, sent } = recordingJobs();

    expect(await remindTesterNow(s.owner.id, s.tester.id, jobs, now)).toEqual({
      status: "sent",
      name: "Bob",
    });
    expect(sent).toEqual([
      {
        name: "reminder",
        data: { assignmentId: s.assignment.id, reminderNumber: 1 },
        key: `reminder:${s.assignment.id}:1`,
      },
    ]);
  });

  it("après une relance : place la relance 2", async () => {
    const s = await setup({ reminderCount: 1 });
    const { jobs, sent } = recordingJobs();

    await remindTesterNow(s.owner.id, s.tester.id, jobs, now);

    expect(sent[0]?.data).toEqual({ assignmentId: s.assignment.id, reminderNumber: 2 });
  });

  it("refuse après les deux relances", async () => {
    const s = await setup({ reminderCount: 2 });
    const { jobs, sent } = recordingJobs();

    expect(await remindTesterNow(s.owner.id, s.tester.id, jobs, now)).toEqual({
      status: "maxReached",
      name: "Bob",
    });
    expect(sent).toEqual([]);
  });

  it("refuse sans micro-test en cours, testeur en pause ou campagne en pause", async () => {
    const cases = [
      [await setup({ assignmentStatus: "COMPLETED" }), "notOpen"],
      [await setup({ testerStatus: "PAUSED" }), "testerUnavailable"],
      [await setup({ campaignStatus: "PAUSED" }), "campaignClosed"],
    ] as const;
    const { jobs, sent } = recordingJobs();

    for (const [s, status] of cases) {
      expect(await remindTesterNow(s.owner.id, s.tester.id, jobs, now)).toEqual({
        status,
        name: "Bob",
      });
    }
    expect(sent).toEqual([]);
  });

  it("ne relance pas le testeur d'un autre porteur", async () => {
    const s = await setup();
    const other = await owner();
    const { jobs, sent } = recordingJobs();

    expect(await remindTesterNow(other.id, s.tester.id, jobs, now)).toEqual({
      status: "notFound",
    });
    expect(sent).toEqual([]);
  });

  it("le tableau de bord montre les relances reçues et le bouton quand il sert", async () => {
    const reminded = await setup({ reminderCount: 1 });
    const done = await setup({ reminderCount: 2 });

    const row = async (s: Awaited<ReturnType<typeof setup>>) =>
      (await getCampaignProgress(s.owner.id, s.campaign.id, now))?.rows[0];

    expect(await row(reminded)).toMatchObject({ reminderCount: 1, canRemind: true });
    expect(await row(done)).toMatchObject({ reminderCount: 2, canRemind: false });
  });
});
