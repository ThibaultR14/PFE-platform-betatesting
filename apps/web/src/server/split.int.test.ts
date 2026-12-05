import {
  FakeProvider,
  FAKE_MODEL,
  type AiProvider,
  type AiRequest,
  type AiResult,
} from "@microbeta/ai";
import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { addMicroTest, getOwnerCorpus } from "./microtests";
import { upsertOwner } from "./owner";
import { addQuestion, getOwnerMicroTest } from "./questions";
import { applySplit, proposeSplit, splitSummary, type ProposeOutcome } from "./split";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];
const FAKE = { provider: new FakeProvider(), model: FAKE_MODEL };

async function setup() {
  const owner = await upsertOwner({
    discordId: `3${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  const campaign = await createCampaign(owner.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants du même campus.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
  return { owner, campaign };
}

/** Un micro-test avec `n` questions (« <titre> 1 », « <titre> 2 »…). */
async function microTestWith(ownerId: string, campaignId: string, title: string, n: number) {
  const mt = await addMicroTest(ownerId, campaignId, {
    title,
    instructions: null,
    estimatedMinutes: 20,
  });
  if (!mt) throw new Error("micro-test non créé");
  for (let i = 1; i <= n; i++) {
    await addQuestion(ownerId, mt.id, {
      type: "RATING",
      prompt: `${title} ${i}`,
      options: null,
      required: true,
    });
  }
  return mt.id;
}

/** Un testeur à qui le micro-test a été envoyé. */
async function assign(campaignId: string, microTestId: string) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `6${Date.now()}${Math.floor(Math.random() * 1000)}`,
      displayName: "Alice",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId,
      scheduledAt: new Date(),
      status: "SENT",
      sentAt: new Date(),
    },
  });
}

/** La proposition telle que le navigateur la renvoie pour l'appliquer. */
function toApply(outcome: ProposeOutcome) {
  if (outcome.status !== "proposed") throw new Error(`pas de proposition : ${outcome.status}`);
  return outcome.after.map(({ questions, ...mt }) => ({
    ...mt,
    questionIds: questions.map((q) => q.id),
  }));
}

async function corpusShape(ownerId: string, campaignId: string) {
  const corpus = await getOwnerCorpus(ownerId, campaignId);
  return Promise.all(
    (corpus?.active ?? []).map(async (mt) => {
      const detail = await getOwnerMicroTest(ownerId, campaignId, mt.id);
      return [mt.title, detail?.active.map((q) => q.prompt)] as const;
    }),
  );
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("proposeSplit", () => {
  it("propose un découpage sans rien enregistrer, et note l'usage IA", async () => {
    const { owner, campaign } = await setup();
    await microTestWith(owner.id, campaign.id, "Tout", 8);

    const outcome = await proposeSplit(owner.id, campaign.id, FAKE);
    expect(outcome.status).toBe("proposed");
    if (outcome.status !== "proposed") return;
    expect(outcome.before.map((mt) => [mt.title, mt.questions.length])).toEqual([["Tout", 8]]);
    expect(outcome.after.map((mt) => mt.questions.map((q) => q.prompt))).toEqual([
      ["Tout 1", "Tout 2", "Tout 3", "Tout 4"],
      ["Tout 5", "Tout 6", "Tout 7", "Tout 8"],
    ]);
    expect(outcome.kept).toBe(0);

    expect(await corpusShape(owner.id, campaign.id)).toHaveLength(1);
    const usage = await prisma.aiUsage.findMany({ where: { campaignId: campaign.id } });
    expect(usage).toMatchObject([{ kind: "SPLIT", model: FAKE_MODEL, userId: owner.id }]);
  });

  it("enregistre chaque appel facturé quand l'IA échoue", async () => {
    const { owner, campaign } = await setup();
    await microTestWith(owner.id, campaign.id, "Tout", 6);
    const usage = { model: "m", inputTokens: 10, outputTokens: 10, costUsd: 0.001 };
    const broken: AiProvider = {
      async generate<T>(_r: AiRequest<T>): Promise<AiResult<T>> {
        return { status: "invalid", detail: "pas du JSON", usage };
      },
    };
    const outcome = await proposeSplit(owner.id, campaign.id, { provider: broken, model: "m" });
    expect(outcome).toEqual({ status: "failed", code: "invalidOutput" });
    expect(await prisma.aiUsage.count({ where: { campaignId: campaign.id, kind: "SPLIT" } })).toBe(
      2,
    );
  });

  it("refuse sous 3 questions découpables, sans appel IA", async () => {
    const { owner, campaign } = await setup();
    await microTestWith(owner.id, campaign.id, "Petit", 2);
    expect(await proposeSplit(owner.id, campaign.id, FAKE)).toEqual({
      status: "tooFewQuestions",
      count: 2,
    });
    expect(await prisma.aiUsage.count({ where: { campaignId: campaign.id } })).toBe(0);
  });

  it("ne montre pas la campagne d'un autre porteur", async () => {
    const { campaign } = await setup();
    const other = await setup();
    expect(await proposeSplit(other.owner.id, campaign.id, FAKE)).toEqual({ status: "notFound" });
    expect(await splitSummary(other.owner.id, campaign.id)).toBeNull();
  });
});

describe("applySplit", () => {
  it("range les questions dans les nouveaux micro-tests, sans en perdre", async () => {
    const { owner, campaign } = await setup();
    await microTestWith(owner.id, campaign.id, "A", 7);
    await microTestWith(owner.id, campaign.id, "B", 4);
    const before = await prisma.question.findMany({
      where: { microTest: { campaignId: campaign.id } },
      select: { id: true, version: true },
    });

    const proposal = toApply(await proposeSplit(owner.id, campaign.id, FAKE));
    expect(await applySplit(owner.id, campaign.id, proposal)).toEqual({
      status: "applied",
      microTestCount: 3,
    });

    expect(await corpusShape(owner.id, campaign.id)).toEqual([
      ["Étape 1", ["A 1", "A 2", "A 3", "A 4"]],
      ["Étape 2", ["A 5", "A 6", "A 7", "B 1"]],
      ["Étape 3", ["B 2", "B 3", "B 4"]],
    ]);
    // Mêmes questions (id, version), déplacées ; les anciens micro-tests sont effacés.
    const after = await prisma.question.findMany({
      where: { microTest: { campaignId: campaign.id } },
      select: { id: true, version: true },
    });
    expect(after.sort((a, b) => a.id.localeCompare(b.id))).toEqual(
      before.sort((a, b) => a.id.localeCompare(b.id)),
    );
    expect(await prisma.microTest.count({ where: { campaignId: campaign.id } })).toBe(3);
  });

  it("ne touche pas aux micro-tests déjà envoyés", async () => {
    const { owner, campaign } = await setup();
    const sent = await microTestWith(owner.id, campaign.id, "Envoyé", 3);
    await assign(campaign.id, sent);
    await microTestWith(owner.id, campaign.id, "Nouveau", 6);

    const outcome = await proposeSplit(owner.id, campaign.id, FAKE);
    expect(outcome).toMatchObject({ status: "proposed", kept: 1 });
    await applySplit(owner.id, campaign.id, toApply(outcome));

    expect(await corpusShape(owner.id, campaign.id)).toEqual([
      ["Envoyé", ["Envoyé 1", "Envoyé 2", "Envoyé 3"]],
      ["Étape 1", ["Nouveau 1", "Nouveau 2", "Nouveau 3"]],
      ["Étape 2", ["Nouveau 4", "Nouveau 5", "Nouveau 6"]],
    ]);
    expect(await splitSummary(owner.id, campaign.id)).toEqual({
      questionCount: 6,
      microTestCount: 2,
      kept: 1,
      possible: true,
    });
  });

  it("refuse si le corpus a changé depuis la proposition", async () => {
    const { owner, campaign } = await setup();
    const mt = await microTestWith(owner.id, campaign.id, "Tout", 6);
    const proposal = toApply(await proposeSplit(owner.id, campaign.id, FAKE));
    await addQuestion(owner.id, mt, {
      type: "YESNO",
      prompt: "Ajoutée après",
      options: null,
      required: true,
    });

    expect(await applySplit(owner.id, campaign.id, proposal)).toEqual({ status: "changed" });
    expect(await corpusShape(owner.id, campaign.id)).toHaveLength(1);
  });

  it("refuse si un micro-test a été envoyé entre-temps", async () => {
    const { owner, campaign } = await setup();
    const mt = await microTestWith(owner.id, campaign.id, "Tout", 6);
    const proposal = toApply(await proposeSplit(owner.id, campaign.id, FAKE));
    await assign(campaign.id, mt);

    expect(await applySplit(owner.id, campaign.id, proposal)).toEqual({ status: "changed" });
  });

  it("refuse une proposition invalide ou la campagne d'un autre porteur", async () => {
    const { owner, campaign } = await setup();
    await microTestWith(owner.id, campaign.id, "Tout", 6);
    const proposal = toApply(await proposeSplit(owner.id, campaign.id, FAKE));
    const other = await setup();

    expect(await applySplit(owner.id, campaign.id, "n'importe quoi")).toEqual({
      status: "invalid",
    });
    expect(
      await applySplit(owner.id, campaign.id, [{ ...proposal[0], title: "" }, proposal[1]]),
    ).toEqual({ status: "invalid" });
    // Une question perdue en route : le découpage n'est plus exact.
    const lost = proposal.map((mt, i) =>
      i === 0 ? { ...mt, questionIds: mt.questionIds.slice(1) } : mt,
    );
    expect(await applySplit(owner.id, campaign.id, lost)).toEqual({ status: "changed" });
    expect(await applySplit(other.owner.id, campaign.id, proposal)).toEqual({
      status: "notFound",
    });
    expect(await corpusShape(owner.id, campaign.id)).toHaveLength(1);
  });
});
