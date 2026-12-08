import {
  FAKE_CORPUS,
  FakeProvider,
  type AiProvider,
  type AiRequest,
  type AiResult,
} from "@microbeta/ai";
import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { generateCampaignCorpus, generateMicroTestDraft } from "./generation";
import { addMicroTest, getOwnerCorpus } from "./microtests";
import { upsertOwner } from "./owner";
import { getOwnerMicroTest } from "./questions";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];
const MODEL = "claude-haiku-5-5";
const USAGE = { model: MODEL, inputTokens: 1500, outputTokens: 4000, costUsd: 0.00215 };

async function setup() {
  const owner = await upsertOwner({
    discordId: `2${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  const campaign = await createCampaign(owner.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants du même campus.",
    productUrl: "https://covoit.example",
    deadline: null,
    welcomeMessage: null,
  });
  return { owner, campaign };
}

/** Fournisseur qui renvoie le corpus simulé avec un usage facturé, et compte ses appels. */
function billedProvider(outputs: unknown[] = [FAKE_CORPUS]) {
  let calls = 0;
  const provider: AiProvider = {
    async generate<T>(_request: AiRequest<T>): Promise<AiResult<T>> {
      const output = outputs[Math.min(calls, outputs.length - 1)];
      calls++;
      return { status: "ok", output: output as T, usage: USAGE };
    },
  };
  return { provider, calls: () => calls };
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("generateCampaignCorpus", () => {
  it("enregistre le brouillon (micro-tests et questions) et l'usage IA", async () => {
    const { owner, campaign } = await setup();
    const outcome = await generateCampaignCorpus(owner.id, campaign.id, {
      provider: billedProvider().provider,
      model: MODEL,
    });
    expect(outcome).toEqual({
      status: "generated",
      microTestCount: 2,
      replaced: { deleted: 0, archived: 0 },
    });

    const corpus = await getOwnerCorpus(owner.id, campaign.id);
    expect(corpus?.active.map((mt) => [mt.title, mt.questionCount])).toEqual([
      ["Première impression", 3],
      ["Inscription", 3],
    ]);
    const second = await getOwnerMicroTest(owner.id, campaign.id, corpus!.active[1]!.id);
    expect(second?.active.map((q) => [q.type, q.options])).toEqual([
      ["RATING", null],
      ["SINGLE", ["Moins d'une minute", "1 à 3 minutes", "Plus de 3 minutes"]],
      ["MULTI", ["Trop de champs", "Textes peu clairs", "Erreurs", "Rien"]],
    ]);

    const usages = await prisma.aiUsage.findMany({ where: { campaignId: campaign.id } });
    expect(usages).toHaveLength(1);
    expect(usages[0]).toMatchObject({
      userId: owner.id,
      kind: "GENERATE",
      model: MODEL,
      inputTokens: 1500,
      outputTokens: 4000,
    });
    expect(usages[0]?.costUsd.toString()).toBe("0.00215");
  });

  it("enregistre l'usage de chaque tentative, même quand la génération échoue", async () => {
    const { owner, campaign } = await setup();
    const invalid = { microTests: [] };
    const { provider, calls } = billedProvider([invalid, invalid]);

    const outcome = await generateCampaignCorpus(owner.id, campaign.id, { provider, model: MODEL });
    expect(outcome).toEqual({ status: "failed", code: "invalidOutput" });
    expect(calls()).toBe(2);
    expect(await prisma.aiUsage.count({ where: { campaignId: campaign.id } })).toBe(2);
    expect((await getOwnerCorpus(owner.id, campaign.id))?.active).toEqual([]);
  });

  it("refuse une campagne qui a déjà des micro-tests, sans appeler l'IA", async () => {
    const { owner, campaign } = await setup();
    await addMicroTest(owner.id, campaign.id, {
      title: "Manuel",
      instructions: null,
      estimatedMinutes: 5,
    });
    const { provider, calls } = billedProvider();

    expect(await generateCampaignCorpus(owner.id, campaign.id, { provider, model: MODEL })).toEqual(
      {
        status: "notEmpty",
      },
    );
    expect(calls()).toBe(0);
  });

  it("deux générations simultanées n'enregistrent qu'un corpus", async () => {
    const { owner, campaign } = await setup();
    const config = { provider: billedProvider().provider, model: MODEL };
    const outcomes = await Promise.all([
      generateCampaignCorpus(owner.id, campaign.id, config),
      generateCampaignCorpus(owner.id, campaign.id, config),
    ]);

    expect(outcomes.map((o) => o.status).sort()).toEqual(["generated", "notEmpty"]);
    expect((await getOwnerCorpus(owner.id, campaign.id))?.active).toHaveLength(2);
  });

  it("refuse la campagne d'un autre porteur", async () => {
    const alice = await setup();
    const bob = await setup();
    const { provider, calls } = billedProvider();

    expect(
      await generateCampaignCorpus(bob.owner.id, alice.campaign.id, { provider, model: MODEL }),
    ).toEqual({
      status: "notFound",
    });
    expect(calls()).toBe(0);
  });

  it("fonctionne avec le fournisseur simulé des E2E (coût nul)", async () => {
    const { owner, campaign } = await setup();
    const outcome = await generateCampaignCorpus(owner.id, campaign.id, {
      provider: new FakeProvider(),
      model: "fake",
    });
    expect(outcome.status).toBe("generated");
    const [usage] = await prisma.aiUsage.findMany({ where: { campaignId: campaign.id } });
    expect(usage).toMatchObject({ model: "fake", inputTokens: 0 });
  });
});

describe("régénérer un corpus existant (#86)", () => {
  it("remplace le corpus : supprime le jamais envoyé, archive l'envoyé, garde ses réponses", async () => {
    const { owner, campaign } = await setup();
    const sent = await addMicroTest(owner.id, campaign.id, {
      title: "Déjà envoyé",
      instructions: null,
      estimatedMinutes: 5,
    });
    await addMicroTest(owner.id, campaign.id, {
      title: "Jamais envoyé",
      instructions: null,
      estimatedMinutes: 5,
    });
    const tester = await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: `t${Date.now()}`,
        displayName: "Alice",
        source: "INVITE_LINK",
        status: "ACTIVE",
      },
    });
    await prisma.assignment.create({
      data: { testerId: tester.id, microTestId: sent!.id, status: "SENT", scheduledAt: new Date() },
    });

    // Sans le mode « remplacer », un corpus non vide est refusé.
    const { provider } = billedProvider();
    expect(await generateCampaignCorpus(owner.id, campaign.id, { provider, model: MODEL })).toEqual(
      { status: "notEmpty" },
    );

    const outcome = await generateCampaignCorpus(
      owner.id,
      campaign.id,
      { provider, model: MODEL },
      undefined,
      "replace",
    );
    expect(outcome).toEqual({
      status: "generated",
      microTestCount: FAKE_CORPUS.microTests.length,
      replaced: { deleted: 1, archived: 1 },
    });
    const corpus = await getOwnerCorpus(owner.id, campaign.id);
    expect(corpus?.active.map((mt) => mt.title)).toEqual(
      FAKE_CORPUS.microTests.map((mt) => mt.title),
    );
    expect(corpus?.archived.map((mt) => mt.title)).toEqual(["Déjà envoyé"]);
    expect(
      await prisma.microTest.count({ where: { title: "Jamais envoyé", campaignId: campaign.id } }),
    ).toBe(0);
  });

  it("si l'IA échoue, l'ancien corpus reste intact", async () => {
    const { owner, campaign } = await setup();
    await addMicroTest(owner.id, campaign.id, {
      title: "Garde-moi",
      instructions: null,
      estimatedMinutes: 5,
    });
    const { provider } = billedProvider([{ microTests: [] }]);
    const outcome = await generateCampaignCorpus(
      owner.id,
      campaign.id,
      { provider, model: MODEL },
      undefined,
      "replace",
    );
    expect(outcome).toMatchObject({ status: "failed", code: "invalidOutput" });
    const corpus = await getOwnerCorpus(owner.id, campaign.id);
    expect(corpus?.active.map((mt) => mt.title)).toEqual(["Garde-moi"]);
  });
});

describe("generateMicroTestDraft (#86)", () => {
  it("renvoie un micro-test sans l'enregistrer, et compte l'opération IA", async () => {
    const { owner, campaign } = await setup();
    await addMicroTest(owner.id, campaign.id, {
      title: "Inscription",
      instructions: null,
      estimatedMinutes: 5,
    });
    const outcome = await generateMicroTestDraft(
      owner.id,
      campaign.id,
      {
        notes: "Le paiement d'une réservation.",
        microTestCount: null,
        minutes: 6,
        questionTypes: ["YESNO"],
        tone: "vous",
      },
      { provider: new FakeProvider(), model: "fake" },
    );
    expect(outcome.status).toBe("generated");
    if (outcome.status !== "generated") return;
    expect(outcome.draft.microTest.instructions).toContain("Le paiement d'une réservation.");
    expect(outcome.draft.microTest.estimatedMinutes).toBe(6);
    expect(outcome.draft.questions.every((q) => q.type === "YESNO")).toBe(true);
    // Rien d'enregistré : toujours un seul micro-test.
    expect(await prisma.microTest.count({ where: { campaignId: campaign.id } })).toBe(1);
    expect(
      await prisma.aiUsage.count({ where: { campaignId: campaign.id, kind: "GENERATE" } }),
    ).toBe(1);
  });

  it("refuse la campagne d'un autre porteur", async () => {
    const alice = await setup();
    const bob = await setup();
    expect(
      await generateMicroTestDraft(bob.owner.id, alice.campaign.id, undefined, {
        provider: new FakeProvider(),
        model: "fake",
      }),
    ).toEqual({ status: "notFound" });
  });
});
