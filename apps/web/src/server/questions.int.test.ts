import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";
import {
  addQuestion,
  getOwnerMicroTest,
  removeQuestion,
  reorderQuestions,
  updateQuestion,
} from "./questions";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function setup() {
  const owner = await upsertOwner({
    discordId: `4${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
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
  const microTest = (await addMicroTest(owner.id, campaign.id, {
    title: "Inscription",
    instructions: null,
    estimatedMinutes: 5,
  }))!;
  return { owner, campaign, microTest };
}

const text = (prompt: string) => ({ type: "TEXT" as const, prompt, options: null, required: true });
const single = (prompt: string, options = ["iPhone", "Android"]) => ({
  type: "SINGLE" as const,
  prompt,
  options,
  required: true,
});

async function load(ownerId: string, campaignId: string, microTestId: string) {
  return (await getOwnerMicroTest(ownerId, campaignId, microTestId))!;
}

/** Envoie le micro-test à un testeur ; avec `answerQuestionId`, il répond à cette question. */
async function sendTo(campaignId: string, microTestId: string, answerQuestionId?: string) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `3${Date.now()}${Math.floor(Math.random() * 1000)}`,
      displayName: "Alice",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId,
      scheduledAt: new Date(),
      status: "SENT",
      sentAt: new Date(),
    },
  });
  if (answerQuestionId) {
    await prisma.answer.create({
      data: {
        assignmentId: assignment.id,
        questionId: answerQuestionId,
        questionSnapshot: {},
        value: "Une réponse",
        channel: "DISCORD",
      },
    });
  }
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("questions", () => {
  it("crée chaque type, dans l'ordre, avec ses choix", async () => {
    const { owner, campaign, microTest } = await setup();
    await addQuestion(owner.id, microTest.id, text("Votre avis ?"));
    await addQuestion(owner.id, microTest.id, {
      type: "RATING",
      prompt: "Facile ?",
      options: null,
      required: true,
    });
    await addQuestion(owner.id, microTest.id, single("Appareil ?"));
    await addQuestion(owner.id, microTest.id, {
      type: "MULTI",
      prompt: "Gênes ?",
      options: ["Lenteur", "Bugs"],
      required: false,
    });
    await addQuestion(owner.id, microTest.id, {
      type: "YESNO",
      prompt: "Recommanderiez-vous ?",
      options: null,
      required: true,
    });

    const { active } = await load(owner.id, campaign.id, microTest.id);
    expect(active.map((q) => [q.type, q.options, q.required, q.version])).toEqual([
      ["TEXT", null, true, 1],
      ["RATING", null, true, 1],
      ["SINGLE", ["iPhone", "Android"], true, 1],
      ["MULTI", ["Lenteur", "Bugs"], false, 1],
      ["YESNO", null, true, 1],
    ]);
  });

  it("réordonne, et refuse un ordre périmé", async () => {
    const { owner, campaign, microTest } = await setup();
    const a = await addQuestion(owner.id, microTest.id, text("A"));
    const b = await addQuestion(owner.id, microTest.id, text("B"));

    expect(await reorderQuestions(owner.id, microTest.id, [b!.id, a!.id])).toBe(true);
    expect((await load(owner.id, campaign.id, microTest.id)).active.map((q) => q.prompt)).toEqual([
      "B",
      "A",
    ]);
    expect(await reorderQuestions(owner.id, microTest.id, [a!.id])).toBe(false);
  });

  it("modifie sans changer la version tant que le micro-test n'a pas été envoyé", async () => {
    const { owner, campaign, microTest } = await setup();
    const q = await addQuestion(owner.id, microTest.id, single("Appareil ?"));

    expect(
      await updateQuestion(
        owner.id,
        q!.id,
        single("Sur quel appareil ?", ["iPhone", "Android", "PC"]),
      ),
    ).toBe("saved");
    const [stored] = (await load(owner.id, campaign.id, microTest.id)).active;
    expect(stored).toMatchObject({
      prompt: "Sur quel appareil ?",
      options: ["iPhone", "Android", "PC"],
      version: 1,
    });
  });

  it("incrémente la version si le micro-test a déjà été envoyé (et pas sans changement)", async () => {
    const { owner, campaign, microTest } = await setup();
    const q = await addQuestion(owner.id, microTest.id, text("Votre avis ?"));
    await sendTo(campaign.id, microTest.id);

    await updateQuestion(owner.id, q!.id, text("Votre avis ?"));
    expect((await load(owner.id, campaign.id, microTest.id)).active[0]?.version).toBe(1);

    await updateQuestion(owner.id, q!.id, text("Votre avis, en une phrase ?"));
    expect((await load(owner.id, campaign.id, microTest.id)).active[0]?.version).toBe(2);
  });

  it("modifier une question déjà répondue incrémente la version sans toucher aux réponses", async () => {
    const { owner, campaign, microTest } = await setup();
    const q = await addQuestion(owner.id, microTest.id, text("Votre avis ?"));
    await sendTo(campaign.id, microTest.id, q!.id);
    const snapshot = { type: "TEXT", prompt: "Votre avis ?", options: null, version: 1 };
    await prisma.answer.updateMany({
      where: { questionId: q!.id },
      data: { questionSnapshot: snapshot },
    });
    const before = await prisma.answer.findMany({ where: { questionId: q!.id } });

    expect(await updateQuestion(owner.id, q!.id, text("Votre avis, en une phrase ?"))).toBe(
      "saved",
    );

    const stored = await prisma.question.findUniqueOrThrow({ where: { id: q!.id } });
    expect(stored).toMatchObject({ prompt: "Votre avis, en une phrase ?", version: 2 });
    // Les réponses gardent la question telle qu'elle a été posée.
    const after = await prisma.answer.findMany({ where: { questionId: q!.id } });
    expect(after).toEqual(before);
    expect(after[0]?.questionSnapshot).toEqual(snapshot);
  });

  it("passer de SINGLE à TEXT efface les choix", async () => {
    const { owner, campaign, microTest } = await setup();
    const q = await addQuestion(owner.id, microTest.id, single("Appareil ?"));
    await updateQuestion(owner.id, q!.id, text("Quel appareil ?"));

    const stored = await prisma.question.findUniqueOrThrow({ where: { id: q!.id } });
    expect(stored.options).toBeNull();
    expect((await load(owner.id, campaign.id, microTest.id)).active[0]?.options).toBeNull();
  });

  it("verrouille le type d'une question qui a des réponses", async () => {
    const { owner, microTest, campaign } = await setup();
    const q = await addQuestion(owner.id, microTest.id, text("Votre avis ?"));
    await sendTo(campaign.id, microTest.id, q!.id);

    expect(await updateQuestion(owner.id, q!.id, single("Votre avis ?"))).toBe("typeLocked");
    expect(await updateQuestion(owner.id, q!.id, text("Votre avis, vraiment ?"))).toBe("saved");
  });

  it("efface une question sans réponse, archive une question avec réponses", async () => {
    const { owner, campaign, microTest } = await setup();
    const a = await addQuestion(owner.id, microTest.id, text("A"));
    const b = await addQuestion(owner.id, microTest.id, text("B"));
    await sendTo(campaign.id, microTest.id, b!.id);

    expect(await removeQuestion(owner.id, a!.id)).toBe("delete");
    expect(await removeQuestion(owner.id, b!.id)).toBe("archive");
    expect(await prisma.question.findUnique({ where: { id: a!.id } })).toBeNull();

    const { active, archived } = await load(owner.id, campaign.id, microTest.id);
    expect(active).toEqual([]);
    expect(archived).toEqual([expect.objectContaining({ id: b!.id, answerCount: 1 })]);
    expect(await removeQuestion(owner.id, b!.id)).toBeNull();
    expect(await updateQuestion(owner.id, b!.id, text("X"))).toBe("notFound");
  });

  it("refuse tout sur un micro-test archivé", async () => {
    const { owner, campaign, microTest } = await setup();
    const q = await addQuestion(owner.id, microTest.id, text("A"));
    await prisma.microTest.update({
      where: { id: microTest.id },
      data: { archivedAt: new Date() },
    });

    expect(await getOwnerMicroTest(owner.id, campaign.id, microTest.id)).toBeNull();
    expect(await addQuestion(owner.id, microTest.id, text("B"))).toBeNull();
    expect(await updateQuestion(owner.id, q!.id, text("C"))).toBe("notFound");
    expect(await removeQuestion(owner.id, q!.id)).toBeNull();
    expect(await reorderQuestions(owner.id, microTest.id, [q!.id])).toBe(false);
  });
});

describe("garde propriétaire sur les questions", () => {
  it("un porteur ne lit ni ne modifie les questions d'un autre", async () => {
    const alice = await setup();
    const bob = await setup();
    const q = await addQuestion(alice.owner.id, alice.microTest.id, text("A"));

    expect(await getOwnerMicroTest(bob.owner.id, alice.campaign.id, alice.microTest.id)).toBeNull();
    // Même avec son propre id de campagne : le micro-test n'en fait pas partie.
    expect(await getOwnerMicroTest(bob.owner.id, bob.campaign.id, alice.microTest.id)).toBeNull();
    expect(await addQuestion(bob.owner.id, alice.microTest.id, text("Intrus"))).toBeNull();
    expect(await updateQuestion(bob.owner.id, q!.id, text("Piraté"))).toBe("notFound");
    expect(await removeQuestion(bob.owner.id, q!.id)).toBeNull();
    expect(await reorderQuestions(bob.owner.id, alice.microTest.id, [q!.id])).toBe(false);

    const { active } = await load(alice.owner.id, alice.campaign.id, alice.microTest.id);
    expect(active.map((x) => x.prompt)).toEqual(["A"]);
  });
});
