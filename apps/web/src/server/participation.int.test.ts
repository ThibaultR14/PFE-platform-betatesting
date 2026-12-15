import {
  addHours,
  EMAIL_LINK_TTL_DAYS,
  signParticipationLink,
  signTesterLink,
  verifyTesterLink,
} from "@microbeta/core";
import { createPrismaClient, type Prisma, type TesterStatus } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";
import {
  acceptParticipation,
  askFromParticipation,
  changeParticipation,
  openParticipation,
  startNextMicroTest,
} from "./participation";
import { addQuestion } from "./questions";
import { openTesterPage, submitWebAnswers } from "./tester-page";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "secret-de-test-des-liens-testeurs-assez-long";
const ownerIds: string[] = [];
const now = new Date("2026-12-15T10:00:00Z");

/** Campagne active de deux micro-tests d'une question, et un testeur par email. */
async function setup(
  status: TesterStatus = "ACTIVE",
  campaignData: Prisma.CampaignUpdateInput = {},
) {
  const owner = await upsertOwner({
    discordId: `2${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  const campaign = await createCampaign(owner.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: "https://covoit.example",
    deadline: null,
    welcomeMessage: null,
  });
  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { status: "ACTIVE", ...campaignData },
  });
  const microTests: { id: string; question: { id: string } }[] = [];
  for (const title of ["Inscription", "Profil"]) {
    const mt = (await addMicroTest(owner.id, campaign.id, {
      title,
      instructions: null,
      estimatedMinutes: 5,
    }))!;
    const question = (await addQuestion(owner.id, mt.id, {
      type: "YESNO",
      prompt: `${title} : clair ?`,
      options: null,
      required: true,
    }))!;
    microTests.push({ ...mt, question });
  }
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      channel: "EMAIL",
      email: `t${Date.now()}${Math.random()}@example.fr`,
      displayName: "Alice",
      source: "INVITE_LINK",
      status,
      consentAt: status === "INVITED" ? null : now,
    },
  });
  const token = await signParticipationLink(tester.id, SECRET, now);
  const assign = (index: number, data: Partial<Prisma.AssignmentUncheckedCreateInput> = {}) =>
    prisma.assignment.create({
      data: {
        testerId: tester.id,
        microTestId: microTests[index]!.id,
        scheduledAt: now,
        ...data,
      },
    });
  const testerStatus = async () =>
    (await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } })).status;
  return { owner, campaign, microTests, tester, token, assign, testerStatus };
}

/** Le jeton d'un chemin `/t/<jeton>`. */
const tokenOf = (path: string) => path.replace(/^\/t\//, "");

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("le lien", () => {
  it("modifié, expiré, d'un autre usage ou d'un testeur supprimé : rien", async () => {
    const s = await setup();
    const assignment = await s.assign(0);
    const later = addHours(now, (EMAIL_LINK_TTL_DAYS + 1) * 24);
    const microTestToken = await signTesterLink(
      { testerId: s.tester.id, assignmentId: assignment.id },
      SECRET,
      now,
    );
    expect(await openParticipation(`${s.token.slice(0, -3)}abc`, SECRET, now)).toBeNull();
    expect(await openParticipation(s.token, SECRET, later)).toBeNull();
    expect(await openParticipation(microTestToken, SECRET, now)).toBeNull();
    // Dans l'autre sens non plus : il n'ouvre pas la page d'un micro-test.
    expect(await openTesterPage(s.token, SECRET, now)).toEqual({ status: "invalid" });

    await prisma.tester.delete({ where: { id: s.tester.id } });
    expect(await openParticipation(s.token, SECRET, now)).toBeNull();
    expect(await changeParticipation(s.token, SECRET, "stop", now)).toEqual({ status: "invalid" });
  });

  it("d'un testeur Discord : refusé, il a les boutons du bot", async () => {
    const s = await setup();
    const discord = await prisma.tester.create({
      data: {
        campaignId: s.campaign.id,
        discordUserId: `1${Date.now()}${Math.random()}`,
        displayName: "Bob",
        source: "INVITE_LINK",
        status: "ACTIVE",
        consentAt: now,
      },
    });
    const token = await signParticipationLink(discord.id, SECRET, now);
    expect(await openParticipation(token, SECRET, now)).toBeNull();
    expect(await changeParticipation(token, SECRET, "stop", now)).toEqual({ status: "invalid" });
  });

  it("ouvrir la page ne change rien", async () => {
    const s = await setup("INVITED");
    const before = await prisma.tester.findUniqueOrThrow({ where: { id: s.tester.id } });
    expect(await openParticipation(s.token, SECRET, now)).toMatchObject({
      testerName: "Alice",
      testerStatus: "INVITED",
      canStartNext: false,
      mayAsk: false,
      campaign: { name: "Covoit", ownerName: "Léa", over: false, duration: { count: 2 } },
    });
    expect(await prisma.tester.findUniqueOrThrow({ where: { id: s.tester.id } })).toEqual(before);
    expect(await prisma.assignment.count({ where: { testerId: s.tester.id } })).toBe(0);
  });
});

describe("l'accord", () => {
  it("active le testeur et planifie le premier micro-test, une seule fois", async () => {
    const s = await setup("INVITED");
    expect(await acceptParticipation(s.token, SECRET, now)).toEqual({ status: "accepted" });
    expect(await acceptParticipation(s.token, SECRET, now)).toEqual({ status: "accepted" });
    expect(
      await prisma.tester.findUniqueOrThrow({
        where: { id: s.tester.id },
        select: { status: true, consentAt: true },
      }),
    ).toEqual({ status: "ACTIVE", consentAt: now });
    const assignments = await prisma.assignment.findMany({ where: { testerId: s.tester.id } });
    expect(assignments).toMatchObject([
      { microTestId: s.microTests[0]!.id, status: "SCHEDULED", scheduledAt: now },
    ]);
  });

  it("refuser désinscrit ; accepter ensuite ne réinscrit pas", async () => {
    const s = await setup("INVITED");
    expect(await changeParticipation(s.token, SECRET, "stop", now)).toEqual({ status: "done" });
    expect(await acceptParticipation(s.token, SECRET, now)).toEqual({ status: "optedOut" });
    expect(await s.testerStatus()).toBe("OPTED_OUT");
  });
});

describe("les options", () => {
  it("pause, reprise, arrêt ; une pause répétée ne casse rien", async () => {
    const s = await setup();
    expect(await changeParticipation(s.token, SECRET, "pause", now)).toEqual({ status: "done" });
    expect(await changeParticipation(s.token, SECRET, "pause", now)).toEqual({ status: "done" });
    expect(await s.testerStatus()).toBe("PAUSED");
    expect(await changeParticipation(s.token, SECRET, "resume", now)).toEqual({ status: "done" });
    expect(await s.testerStatus()).toBe("ACTIVE");
    expect(await changeParticipation(s.token, SECRET, "stop", now)).toEqual({ status: "done" });
    expect(await s.testerStatus()).toBe("OPTED_OUT");
    expect(await changeParticipation(s.token, SECRET, "resume", now)).toEqual({
      status: "notAllowed",
    });
  });

  it("un inactif reprend, et ses relances repartent de zéro", async () => {
    const s = await setup("INACTIVE");
    const assignment = await s.assign(0, { status: "SENT", sentAt: now, reminderCount: 2 });
    expect(await changeParticipation(s.token, SECRET, "resume", now)).toEqual({ status: "done" });
    expect(await s.testerStatus()).toBe("ACTIVE");
    expect(
      (await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } })).reminderCount,
    ).toBe(0);
  });

  it("une question arrive dans la boîte de réception du porteur", async () => {
    const s = await setup("PAUSED");
    expect(await askFromParticipation(s.token, SECRET, "  ", now)).toEqual({
      status: "error",
      error: "required",
    });
    expect(await askFromParticipation(s.token, SECRET, " Ça marche sur iPad ? ", now)).toEqual({
      status: "asked",
    });
    expect(
      await prisma.testerQuestion.findMany({ where: { testerId: s.tester.id } }),
    ).toMatchObject([{ body: "Ça marche sur iPad ?", status: "OPEN" }]);
  });

  it("pas de question avant l'accord, ni après un arrêt", async () => {
    for (const status of ["INVITED", "OPTED_OUT"] as const) {
      const s = await setup(status);
      expect(await askFromParticipation(s.token, SECRET, "Bonjour", now)).toEqual({
        status: "notAllowed",
      });
      expect(await prisma.testerQuestion.count({ where: { testerId: s.tester.id } })).toBe(0);
    }
  });
});

describe("la progression et le micro-test suivant", () => {
  it("mène au micro-test en cours, avec un lien valable", async () => {
    const s = await setup();
    const assignment = await s.assign(0, { status: "SENT", sentAt: now });
    const page = await openParticipation(s.token, SECRET, now);
    expect(page).toMatchObject({
      progress: { completed: 0, total: 2, remaining: 2 },
      current: { title: "Inscription" },
      canStartNext: false,
    });
    expect(await verifyTesterLink(tokenOf(page!.current!.href), SECRET, now)).toEqual({
      testerId: s.tester.id,
      assignmentId: assignment.id,
    });
  });

  it("ouvre le suivant avant sa date : il passe SENT maintenant, un double clic le rouvre", async () => {
    const s = await setup();
    await s.assign(0, { status: "COMPLETED", completedAt: now });
    const next = await s.assign(1, { scheduledAt: addHours(now, 48) });
    expect(await openParticipation(s.token, SECRET, now)).toMatchObject({
      progress: { completed: 1, total: 2, remaining: 1 },
      current: null,
      nextAt: addHours(now, 48),
      canStartNext: true,
    });

    const opened = await startNextMicroTest(s.token, SECRET, now);
    const again = await startNextMicroTest(s.token, SECRET, addHours(now, 1));
    for (const result of [opened, again]) {
      expect(result.status).toBe("open");
      const path = result.status === "open" ? result.path : "";
      expect((await verifyTesterLink(tokenOf(path), SECRET, now))?.assignmentId).toBe(next.id);
    }
    expect(await prisma.assignment.findUniqueOrThrow({ where: { id: next.id } })).toMatchObject({
      status: "SENT",
      sentAt: now,
      currentQuestionIdx: 0,
    });
  });

  it("pas de suivant en pause, campagne en pause, date limite passée ou tout terminé", async () => {
    const paused = await setup("PAUSED");
    await paused.assign(0);
    const campaignPaused = await setup("ACTIVE", { status: "PAUSED" });
    await campaignPaused.assign(0);
    const over = await setup("ACTIVE", { deadline: addHours(now, -1) });
    await over.assign(0);
    const done = await setup();
    await done.assign(0, { status: "COMPLETED", completedAt: now });
    await done.assign(1, { status: "COMPLETED", completedAt: now });

    for (const s of [paused, campaignPaused, over, done]) {
      expect((await openParticipation(s.token, SECRET, now))?.canStartNext).toBe(false);
      expect(await startNextMicroTest(s.token, SECRET, now)).toEqual({ status: "unavailable" });
      expect(
        await prisma.assignment.count({ where: { testerId: s.tester.id, status: "SENT" } }),
      ).toBe(0);
    }
  });
});

describe("page de réponse d'un testeur par email", () => {
  it("mène à « Ma participation », et propose le suivant une fois terminé", async () => {
    const s = await setup();
    const assignment = await s.assign(0, { status: "SENT", sentAt: now });
    const microTestToken = await signTesterLink(
      { testerId: s.tester.id, assignmentId: assignment.id },
      SECRET,
      now,
      EMAIL_LINK_TTL_DAYS,
    );
    const page = await openTesterPage(microTestToken, SECRET, now);
    expect(page).toMatchObject({ status: "open", emailTester: { canStartNext: false } });

    const { question } = s.microTests[0]!;
    const result = await submitWebAnswers(
      microTestToken,
      SECRET,
      new Map([[question.id, { version: 1, values: ["yes"] }]]),
      now,
    );
    expect(result).toMatchObject({
      status: "completed",
      nextStarted: false,
      emailTester: { canStartNext: true },
    });
    const participationToken =
      result.status === "completed" ? result.emailTester!.participationToken : "";
    expect(await startNextMicroTest(participationToken, SECRET, now)).toMatchObject({
      status: "open",
    });
    // Page rouverte : le suivant est déjà commencé.
    expect(await openTesterPage(microTestToken, SECRET, now)).toMatchObject({
      status: "completed",
      nextAt: null,
      nextStarted: true,
      emailTester: { canStartNext: false },
    });
  });
});
