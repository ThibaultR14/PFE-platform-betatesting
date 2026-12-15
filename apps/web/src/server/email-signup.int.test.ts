import { PLAN_LIMITS } from "@microbeta/core";
import { createPrismaClient, type CampaignStatus, type TesterStatus } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { emailSignupEnabled, signUpByEmail } from "./email-signup";
import { upsertOwner } from "./owner";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function setup(status: CampaignStatus = "ACTIVE") {
  const owner = await upsertOwner({
    discordId: `5${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  const campaign = await createCampaign(owner.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status } });
  const sent: { name: string; data: object }[] = [];
  const jobs: JobSender = {
    async send(name, data) {
      sent.push({ name, data });
      return "job-id";
    },
  };
  const signUp = (name: unknown = "Alice", email: unknown = "alice@example.fr") =>
    signUpByEmail({ inviteCode: campaign.inviteCode, name, email, jobs });
  const testers = () => prisma.tester.findMany({ where: { campaignId: campaign.id } });
  const emailTester = (status: TesterStatus) =>
    prisma.tester.create({
      data: {
        campaignId: campaign.id,
        channel: "EMAIL",
        email: "alice@example.fr",
        displayName: "Alice",
        source: "INVITE_LINK",
        status,
      },
    });
  return { campaign, sent, jobs, signUp, testers, emailTester };
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("signUpByEmail", () => {
  it("crée un testeur par email sans accord, et place le mail de confirmation", async () => {
    const s = await setup();
    expect(await s.signUp("  Alice ", " Alice@Example.fr ")).toEqual({ status: "emailSent" });

    const [tester] = await s.testers();
    expect(tester).toMatchObject({
      channel: "EMAIL",
      email: "alice@example.fr",
      discordUserId: null,
      displayName: "Alice",
      source: "INVITE_LINK",
      status: "INVITED",
      consentAt: null,
    });
    expect(s.sent).toEqual([{ name: "send-welcome", data: { testerId: tester!.id } }]);
    expect(await prisma.assignment.count({ where: { testerId: tester!.id } })).toBe(0);
  });

  it("champs invalides : erreurs par champ, rien n'est créé", async () => {
    const s = await setup();
    expect(await s.signUp("", "pas-une-adresse")).toEqual({
      status: "invalid",
      errors: { name: "required", email: "invalid" },
    });
    expect(await s.testers()).toEqual([]);
    expect(s.sent).toEqual([]);
  });

  it("adresse déjà inscrite sans accord : le mail est redemandé, pas de second testeur", async () => {
    const s = await setup();
    const tester = await s.emailTester("INVITED");
    expect(await s.signUp("Autre nom", "ALICE@example.fr")).toEqual({ status: "emailSent" });
    expect(await s.testers()).toEqual([tester]);
    expect(s.sent).toEqual([{ name: "send-welcome", data: { testerId: tester.id } }]);
  });

  it.each(["ACTIVE", "PAUSED", "OPTED_OUT"] as const)(
    "adresse d'un testeur %s : même réponse, mais rien ne part ni ne change",
    async (status) => {
      const s = await setup();
      const tester = await s.emailTester(status);
      expect(await s.signUp()).toEqual({ status: "emailSent" });
      expect(await s.testers()).toEqual([tester]);
      expect(s.sent).toEqual([]);
    },
  );

  it("deux envois simultanés du formulaire : un seul testeur", async () => {
    const s = await setup();
    const outcomes = await Promise.all([s.signUp(), s.signUp(), s.signUp()]);
    expect(outcomes).toEqual(Array(3).fill({ status: "emailSent" }));
    expect(await s.testers()).toHaveLength(1);
  });

  it("un testeur Discord avec la même adresse de secours n'est pas touché", async () => {
    const s = await setup();
    await prisma.tester.create({
      data: {
        campaignId: s.campaign.id,
        discordUserId: `4${Date.now()}${Math.random()}`,
        email: "alice@example.fr",
        displayName: "Alice Discord",
        source: "INVITE_LINK",
        status: "ACTIVE",
      },
    });
    expect(await s.signUp()).toEqual({ status: "emailSent" });
    expect((await s.testers()).map((t) => t.channel).sort()).toEqual(["DISCORD", "EMAIL"]);
  });

  it.each(["DRAFT", "PAUSED", "DONE"] as const)(
    "campagne %s : fermée, rien n'est créé",
    async (status) => {
      const s = await setup(status);
      expect(await s.signUp()).toEqual({ status: "closed" });
      expect(await s.testers()).toEqual([]);
    },
  );

  it("campagne complète : la même réponse pour une adresse nouvelle ou déjà inscrite", async () => {
    const s = await setup();
    await s.emailTester("ACTIVE");
    const limit = PLAN_LIMITS.FREE.testersPerCampaign;
    await prisma.tester.createMany({
      data: Array.from({ length: limit - 1 }, (_, i) => ({
        campaignId: s.campaign.id,
        discordUserId: `3${Date.now()}${i}`,
        displayName: `T${i}`,
        source: "INVITE_LINK" as const,
      })),
    });
    expect(await s.signUp("Bob", "bob@example.fr")).toEqual({ status: "full" });
    expect(await s.signUp()).toEqual({ status: "full" });
    expect(await s.testers()).toHaveLength(limit);
    expect(s.sent).toEqual([]);
  });

  it("code d'invitation inconnu", async () => {
    const { jobs } = await setup();
    expect(
      await signUpByEmail({ inviteCode: "INCONNU", name: "Alice", email: "a@b.fr", jobs }),
    ).toEqual({ status: "notFound" });
  });
});

describe("emailSignupEnabled", () => {
  it("proposée par défaut, masquée avec TESTER_EMAIL_SIGNUP=off", () => {
    const env = (value?: string) =>
      ({ TESTER_EMAIL_SIGNUP: value }) as unknown as NodeJS.ProcessEnv;
    expect(emailSignupEnabled(env())).toBe(true);
    expect(emailSignupEnabled(env(""))).toBe(true);
    expect(emailSignupEnabled(env("off"))).toBe(false);
  });
});
