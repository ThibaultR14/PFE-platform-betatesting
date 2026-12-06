import { FAKE_CORPUS, type AiProvider, type AiRequest, type AiResult } from "@microbeta/ai";
import type { JoinSession, Plan } from "@microbeta/core";
import { createPrismaClient, Prisma } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, describe, expect, it } from "vitest";
import { changeCampaignStatus } from "./campaign-status";
import { createCampaign } from "./campaigns";
import { FakeDiscordApi } from "./discord-oauth";
import { generateCampaignCorpus } from "./generation";
import { acceptInvitation, getInvitation } from "./invitation";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";
import {
  activeCampaignCount,
  aiOperationsThisMonth,
  canStartAiOperation,
  ownerQuotas,
  testerCount,
} from "./quota";
import { addQuestion } from "./questions";
import { proposeSplit } from "./split";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];
const MODEL = "m";
const USAGE = { model: MODEL, inputTokens: 10, outputTokens: 20, costUsd: 0 };

async function owner(plan: Plan = "FREE") {
  const created = await upsertOwner({
    discordId: `5${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(created.id);
  await prisma.user.update({ where: { id: created.id }, data: { plan } });
  return { ...created, plan };
}

/** Campagne prête à lancer (un micro-test avec une question), dans le statut voulu. */
async function campaign(ownerId: string, status: "DRAFT" | "ACTIVE" | "PAUSED" | "DONE" = "DRAFT") {
  const created = await createCampaign(ownerId, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
  const mt = (await addMicroTest(ownerId, created.id, {
    title: "A",
    instructions: null,
    estimatedMinutes: 5,
  }))!;
  await addQuestion(ownerId, mt.id, { type: "YESNO", prompt: "Q", options: null, required: true });
  if (status !== "DRAFT") {
    await prisma.campaign.update({ where: { id: created.id }, data: { status } });
  }
  return created;
}

async function emptyCampaign(ownerId: string) {
  return createCampaign(ownerId, {
    name: "Vide",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
}

async function testers(campaignId: string, count: number, status: "INVITED" | "OPTED_OUT") {
  await prisma.tester.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      campaignId,
      discordUserId: `${status}-${i}-${Math.random()}`,
      displayName: `T${i}`,
      source: "INVITE_LINK" as const,
      status,
    })),
  });
}

/** Lignes `AiUsage` : `calls` appels pour chacune des `operations` opérations. */
async function aiUsage(
  userId: string,
  operations: number,
  { calls = 1, createdAt = new Date(), withId = true } = {},
) {
  for (let op = 0; op < operations; op++) {
    const operationId = withId ? `op-${userId}-${op}-${Math.random()}` : null;
    for (let c = 0; c < calls; c++) {
      await prisma.aiUsage.create({
        data: {
          userId,
          kind: "GENERATE",
          operationId,
          model: MODEL,
          inputTokens: 1,
          outputTokens: 1,
          costUsd: new Prisma.Decimal(0),
          createdAt,
        },
      });
    }
  }
}

function billedProvider(output: unknown = FAKE_CORPUS) {
  let calls = 0;
  const provider: AiProvider = {
    async generate<T>(_request: AiRequest<T>): Promise<AiResult<T>> {
      calls++;
      return { status: "ok", output: output as T, usage: USAGE };
    },
  };
  return { provider, calls: () => calls };
}

const join = (inviteCode: string, discordUserId = `9${Date.now()}${Math.random()}`) => {
  const session: JoinSession = {
    discordUserId,
    displayName: "Alice",
    accessToken: "jeton",
    inviteCode,
  };
  const jobs: JobSender = { send: async () => "job-id" };
  return acceptInvitation({ inviteCode, session, discord: new FakeDiscordApi(), jobs });
};

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("compteurs", () => {
  it("campagnes lancées : actives et en pause, pas les brouillons ni les terminées", async () => {
    const o = await owner();
    await campaign(o.id, "DRAFT");
    await campaign(o.id, "ACTIVE");
    await campaign(o.id, "PAUSED");
    await campaign(o.id, "DONE");
    expect(await activeCampaignCount(o.id)).toBe(2);
  });

  it("testeurs : tous sauf les désinscrits", async () => {
    const o = await owner();
    const c = await campaign(o.id, "ACTIVE");
    await testers(c.id, 3, "INVITED");
    await testers(c.id, 2, "OPTED_OUT");
    expect(await testerCount(c.id)).toBe(3);
  });

  it("opérations IA : une par operationId, une par ligne sans id, ce mois-ci seulement", async () => {
    const o = await owner();
    await aiUsage(o.id, 2, { calls: 2 });
    await aiUsage(o.id, 1, { withId: false, calls: 2 });
    await aiUsage(o.id, 4, { createdAt: new Date("2026-10-15T12:00:00Z") });
    expect(await aiOperationsThisMonth(o.id, new Date("2026-12-06T12:00:00Z"))).toBe(4);
  });

  it("ownerQuotas : consommation et remise à zéro", async () => {
    const o = await owner();
    await campaign(o.id, "ACTIVE");
    await aiUsage(o.id, 1);
    const quotas = await ownerQuotas(o, new Date());
    expect(quotas.activeCampaigns).toMatchObject({ used: 1, limit: 1, reached: true });
    expect(quotas.aiGenerations).toMatchObject({ used: 1, limit: 3, reached: false });
    expect(quotas.aiResetsAt.getTime()).toBeGreaterThan(Date.now());
  });
});

describe("campagnes actives (lancement)", () => {
  it("Gratuit : une seule campagne lancée ; une pause n'en libère pas, terminer si", async () => {
    const o = await owner("FREE");
    const first = await campaign(o.id);
    const second = await campaign(o.id);

    expect(await changeCampaignStatus(o.id, first.id, "launch")).toMatchObject({
      status: "changed",
    });
    expect(await changeCampaignStatus(o.id, second.id, "launch")).toEqual({
      status: "quotaReached",
    });
    await changeCampaignStatus(o.id, first.id, "pause");
    expect(await changeCampaignStatus(o.id, second.id, "launch")).toEqual({
      status: "quotaReached",
    });
    await changeCampaignStatus(o.id, first.id, "finish");
    expect(await changeCampaignStatus(o.id, second.id, "launch")).toMatchObject({
      status: "changed",
      campaignStatus: "ACTIVE",
    });
  });

  it("Pro : cinq campagnes lancées, pas six", async () => {
    const o = await owner("PRO");
    for (let i = 0; i < 5; i++) await campaign(o.id, "ACTIVE");
    const sixth = await campaign(o.id);
    expect(await changeCampaignStatus(o.id, sixth.id, "launch")).toEqual({
      status: "quotaReached",
    });
    expect((await prisma.campaign.findUnique({ where: { id: sixth.id } }))?.status).toBe("DRAFT");
  });

  it("deux lancements simultanés ne dépassent pas la limite", async () => {
    const o = await owner("FREE");
    const [a, b] = [await campaign(o.id), await campaign(o.id)];
    const outcomes = await Promise.all([
      changeCampaignStatus(o.id, a.id, "launch"),
      changeCampaignStatus(o.id, b.id, "launch"),
    ]);
    expect(outcomes.map((x) => x.status).sort()).toEqual(["changed", "quotaReached"]);
    expect(await activeCampaignCount(o.id)).toBe(1);
  });

  it("après un passage de Pro à Gratuit : rien n'est coupé, la reprise reste possible", async () => {
    const o = await owner("FREE");
    const paused = await campaign(o.id, "PAUSED");
    await campaign(o.id, "ACTIVE");
    await campaign(o.id, "ACTIVE");
    expect(await changeCampaignStatus(o.id, paused.id, "resume")).toMatchObject({
      status: "changed",
    });
    expect(await changeCampaignStatus(o.id, (await campaign(o.id)).id, "launch")).toEqual({
      status: "quotaReached",
    });
  });

  it("la création d'un brouillon n'est pas limitée", async () => {
    const o = await owner("FREE");
    await campaign(o.id, "ACTIVE");
    await expect(campaign(o.id)).resolves.toMatchObject({ status: "DRAFT" });
  });
});

describe("testeurs par campagne (inscription)", () => {
  it("Gratuit : 10 testeurs, le 11e est refusé sans être ajouté", async () => {
    const o = await owner("FREE");
    const c = await campaign(o.id, "ACTIVE");
    await testers(c.id, 9, "INVITED");
    expect((await getInvitation(c.inviteCode))?.full).toBe(false);

    expect(await join(c.inviteCode)).toEqual({ status: "joined" });
    expect((await getInvitation(c.inviteCode))?.full).toBe(true);
    expect(await join(c.inviteCode)).toEqual({ status: "full" });
    expect(await testerCount(c.id)).toBe(10);
  });

  it("les désinscrits libèrent leur place", async () => {
    const o = await owner("FREE");
    const c = await campaign(o.id, "ACTIVE");
    await testers(c.id, 9, "INVITED");
    await testers(c.id, 5, "OPTED_OUT");
    expect(await join(c.inviteCode)).toEqual({ status: "joined" });
  });

  it("Pro : 100 testeurs, pas 101", async () => {
    const o = await owner("PRO");
    const c = await campaign(o.id, "ACTIVE");
    await testers(c.id, 99, "INVITED");
    expect(await join(c.inviteCode)).toEqual({ status: "joined" });
    expect(await join(c.inviteCode)).toEqual({ status: "full" });
  });

  it("un testeur déjà inscrit garde sa place quand la campagne est complète", async () => {
    const o = await owner("FREE");
    const c = await campaign(o.id, "ACTIVE");
    await testers(c.id, 9, "INVITED");
    const discordUserId = `deja-${Math.random()}`;
    expect(await join(c.inviteCode, discordUserId)).toEqual({ status: "joined" });
    expect(await join(c.inviteCode, discordUserId)).toEqual({ status: "alreadyJoined" });
  });

  it("inscriptions simultanées pour la dernière place : une seule passe", async () => {
    const o = await owner("FREE");
    const c = await campaign(o.id, "ACTIVE");
    await testers(c.id, 9, "INVITED");
    const outcomes = await Promise.all([join(c.inviteCode), join(c.inviteCode)]);
    expect(outcomes.map((x) => x.status).sort()).toEqual(["full", "joined"]);
    expect(await testerCount(c.id)).toBe(10);
  });
});

describe("opérations IA par mois (génération et découpage)", () => {
  it("Gratuit : 3 opérations, la 4e est refusée sans appeler l'IA", async () => {
    const o = await owner("FREE");
    await aiUsage(o.id, 2);
    const c1 = await emptyCampaign(o.id);
    const first = billedProvider();
    expect(
      await generateCampaignCorpus(o.id, c1.id, { provider: first.provider, model: MODEL }),
    ).toMatchObject({ status: "generated" });

    const c2 = await emptyCampaign(o.id);
    const second = billedProvider();
    expect(
      await generateCampaignCorpus(o.id, c2.id, { provider: second.provider, model: MODEL }),
    ).toEqual({ status: "quotaReached" });
    expect(second.calls()).toBe(0);
  });

  it("une nouvelle tentative ne compte pas comme une opération de plus", async () => {
    const o = await owner("FREE");
    const c = await emptyCampaign(o.id);
    const invalid = { microTests: [] };
    const { provider, calls } = billedProvider(invalid);
    expect(await generateCampaignCorpus(o.id, c.id, { provider, model: MODEL })).toEqual({
      status: "failed",
      code: "invalidOutput",
    });
    expect(calls()).toBe(2);
    const rows = await prisma.aiUsage.findMany({ where: { campaignId: c.id } });
    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((r) => r.operationId)).size).toBe(1);
    expect(rows[0]?.operationId).not.toBeNull();
    expect(await aiOperationsThisMonth(o.id)).toBe(1);
  });

  it("le découpage compte aussi, et est refusé une fois la limite atteinte", async () => {
    const o = await owner("FREE");
    await aiUsage(o.id, 3);
    const c = await campaign(o.id);
    const { provider, calls } = billedProvider();
    expect(await proposeSplit(o.id, c.id, { provider, model: MODEL })).toMatchObject({
      // 1 question : trop peu pour découper, refusé avant même le quota.
      status: "tooFewQuestions",
    });
    const mt = (await addMicroTest(o.id, c.id, {
      title: "B",
      instructions: null,
      estimatedMinutes: 5,
    }))!;
    for (const prompt of ["Q2", "Q3"]) {
      await addQuestion(o.id, mt.id, { type: "YESNO", prompt, options: null, required: true });
    }
    expect(await proposeSplit(o.id, c.id, { provider, model: MODEL })).toEqual({
      status: "quotaReached",
    });
    expect(calls()).toBe(0);
  });

  it("Pro : 50 opérations, pas 51", async () => {
    const o = await owner("PRO");
    await aiUsage(o.id, 49);
    expect(await canStartAiOperation(o.id)).toBe(true);
    await aiUsage(o.id, 1);
    expect(await canStartAiOperation(o.id)).toBe(false);
  });

  it("les opérations du mois précédent ne comptent plus", async () => {
    const o = await owner("FREE");
    await aiUsage(o.id, 3, { createdAt: new Date("2026-11-30T22:30:00Z") });
    // 30 novembre 23:30 à Paris : encore novembre.
    expect(await canStartAiOperation(o.id, new Date("2026-11-30T22:45:00Z"))).toBe(false);
    // 1er décembre 00:15 à Paris : nouveau mois.
    expect(await canStartAiOperation(o.id, new Date("2026-11-30T23:15:00Z"))).toBe(true);
  });
});
