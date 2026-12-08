import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import {
  addMicroTest,
  createMicroTestWithQuestions,
  getOwnerCorpus,
  removeMicroTest,
  reorderMicroTests,
  updateMicroTest,
} from "./microtests";
import { upsertOwner } from "./owner";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function setup() {
  const owner = await upsertOwner({
    discordId: `6${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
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
  return { owner, campaign };
}

const mt = (title: string, estimatedMinutes = 5) => ({
  title,
  instructions: null,
  estimatedMinutes,
});

async function titles(ownerId: string, campaignId: string) {
  const corpus = await getOwnerCorpus(ownerId, campaignId);
  return corpus?.active.map((m) => m.title);
}

/** Un testeur à qui le micro-test a été envoyé (ou seulement planifié). */
async function assign(campaignId: string, microTestId: string, sent: boolean) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `5${Date.now()}${Math.floor(Math.random() * 1000)}`,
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
      status: sent ? "SENT" : "SCHEDULED",
      sentAt: sent ? new Date() : null,
    },
  });
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("corpus", () => {
  it("ajoute les micro-tests à la fin, dans l'ordre", async () => {
    const { owner, campaign } = await setup();
    await addMicroTest(owner.id, campaign.id, mt("Un"));
    await addMicroTest(owner.id, campaign.id, mt("Deux"));
    await addMicroTest(owner.id, campaign.id, mt("Trois"));

    expect(await titles(owner.id, campaign.id)).toEqual(["Un", "Deux", "Trois"]);
  });

  it("réordonne, et l'ordre est relu tel quel", async () => {
    const { owner, campaign } = await setup();
    const a = await addMicroTest(owner.id, campaign.id, mt("A"));
    const b = await addMicroTest(owner.id, campaign.id, mt("B"));
    const c = await addMicroTest(owner.id, campaign.id, mt("C"));

    expect(await reorderMicroTests(owner.id, campaign.id, [c!.id, a!.id, b!.id])).toBe(true);
    expect(await titles(owner.id, campaign.id)).toEqual(["C", "A", "B"]);
  });

  it("refuse un ordre qui ne correspond plus au corpus", async () => {
    const { owner, campaign } = await setup();
    const a = await addMicroTest(owner.id, campaign.id, mt("A"));
    await addMicroTest(owner.id, campaign.id, mt("B"));

    expect(await reorderMicroTests(owner.id, campaign.id, [a!.id])).toBe(false);
    expect(await titles(owner.id, campaign.id)).toEqual(["A", "B"]);
  });

  it("modifie titre, consignes et durée", async () => {
    const { owner, campaign } = await setup();
    const a = await addMicroTest(owner.id, campaign.id, mt("A"));

    expect(
      await updateMicroTest(owner.id, a!.id, {
        title: "Inscription",
        instructions: "Créez un compte.",
        estimatedMinutes: 7,
      }),
    ).toBe(true);
    const [stored] = (await getOwnerCorpus(owner.id, campaign.id))!.active;
    expect(stored).toMatchObject({
      title: "Inscription",
      instructions: "Créez un compte.",
      estimatedMinutes: 7,
    });
  });

  it("efface un micro-test jamais attribué, avec ses questions", async () => {
    const { owner, campaign } = await setup();
    const a = await addMicroTest(owner.id, campaign.id, mt("A"));
    await prisma.question.create({
      data: { microTestId: a!.id, position: 0, type: "TEXT", prompt: "Qu'en pensez-vous ?" },
    });

    expect(await removeMicroTest(owner.id, a!.id)).toBe("delete");
    expect(await prisma.microTest.findUnique({ where: { id: a!.id } })).toBeNull();
    expect(await prisma.question.count({ where: { microTestId: a!.id } })).toBe(0);
  });

  it.each([
    ["déjà envoyé", true],
    ["seulement planifié", false],
  ])("archive un micro-test %s au lieu de l'effacer", async (_case, sent) => {
    const { owner, campaign } = await setup();
    const a = await addMicroTest(owner.id, campaign.id, mt("A"));
    await addMicroTest(owner.id, campaign.id, mt("B"));
    await assign(campaign.id, a!.id, sent);

    expect(await removeMicroTest(owner.id, a!.id)).toBe("archive");
    const corpus = await getOwnerCorpus(owner.id, campaign.id);
    expect(corpus?.active.map((m) => m.title)).toEqual(["B"]);
    expect(corpus?.archived).toEqual([
      expect.objectContaining({ id: a!.id, sentCount: sent ? 1 : 0 }),
    ]);

    // Un micro-test archivé ne se supprime ni ne se modifie plus.
    expect(await removeMicroTest(owner.id, a!.id)).toBeNull();
    expect(await updateMicroTest(owner.id, a!.id, mt("X"))).toBe(false);
  });

  it("compte les questions actives et les envois", async () => {
    const { owner, campaign } = await setup();
    const a = await addMicroTest(owner.id, campaign.id, mt("A"));
    await prisma.question.createMany({
      data: [
        { microTestId: a!.id, position: 0, type: "TEXT", prompt: "Q1" },
        { microTestId: a!.id, position: 1, type: "YESNO", prompt: "Q2" },
        { microTestId: a!.id, position: 2, type: "YESNO", prompt: "Q3", archivedAt: new Date() },
      ],
    });
    await assign(campaign.id, a!.id, true);
    await assign(campaign.id, a!.id, false);

    const [stored] = (await getOwnerCorpus(owner.id, campaign.id))!.active;
    expect(stored).toMatchObject({ questionCount: 2, sentCount: 1, assignmentCount: 2 });
  });
});

describe("garde propriétaire sur le corpus", () => {
  it("un porteur ne lit ni ne modifie le corpus d'un autre", async () => {
    const alice = await setup();
    const bob = await setup();
    const a = await addMicroTest(alice.owner.id, alice.campaign.id, mt("A"));

    expect(await getOwnerCorpus(bob.owner.id, alice.campaign.id)).toBeNull();
    expect(await addMicroTest(bob.owner.id, alice.campaign.id, mt("Intrus"))).toBeNull();
    expect(await updateMicroTest(bob.owner.id, a!.id, mt("Piraté"))).toBe(false);
    expect(await removeMicroTest(bob.owner.id, a!.id)).toBeNull();
    expect(await reorderMicroTests(bob.owner.id, alice.campaign.id, [a!.id])).toBe(false);

    expect(await titles(alice.owner.id, alice.campaign.id)).toEqual(["A"]);
  });
});

describe("création d'un micro-test avec ses questions (#82)", () => {
  const draft = {
    microTest: { title: "Inscription", instructions: "Créez un compte.", estimatedMinutes: 6 },
    questions: [
      { type: "RATING" as const, prompt: "Facile ?", options: null, required: true },
      { type: "MULTI" as const, prompt: "Gêné par ?", options: ["Lenteur", "Bug"], required: true },
      { type: "TEXT" as const, prompt: "Un mot ?", options: null, required: false },
    ],
  };

  it("crée le micro-test à la fin du corpus, avec ses questions dans l'ordre", async () => {
    const { owner, campaign } = await setup();
    await addMicroTest(owner.id, campaign.id, mt("Accueil"));
    const created = await createMicroTestWithQuestions(owner.id, campaign.id, draft);
    expect(created).not.toBeNull();

    expect(await titles(owner.id, campaign.id)).toEqual(["Accueil", "Inscription"]);
    const questions = await prisma.question.findMany({
      where: { microTestId: created!.id },
      orderBy: { position: "asc" },
      select: {
        position: true,
        type: true,
        prompt: true,
        options: true,
        required: true,
        version: true,
      },
    });
    expect(questions).toEqual([
      {
        position: 0,
        type: "RATING",
        prompt: "Facile ?",
        options: null,
        required: true,
        version: 1,
      },
      {
        position: 1,
        type: "MULTI",
        prompt: "Gêné par ?",
        options: ["Lenteur", "Bug"],
        required: true,
        version: 1,
      },
      { position: 2, type: "TEXT", prompt: "Un mot ?", options: null, required: false, version: 1 },
    ]);
  });

  it("refuse la campagne d'un autre porteur, sans rien créer", async () => {
    const alice = await setup();
    const bob = await setup();
    expect(await createMicroTestWithQuestions(bob.owner.id, alice.campaign.id, draft)).toBeNull();
    expect(await prisma.microTest.count({ where: { campaignId: alice.campaign.id } })).toBe(0);
  });
});
