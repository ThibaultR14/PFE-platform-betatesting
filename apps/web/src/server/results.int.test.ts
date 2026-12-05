import { questionSnapshot } from "@microbeta/core";
import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";
import { addQuestion, removeQuestion, updateQuestion } from "./questions";
import { getCampaignResults } from "./results";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function setup() {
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
  const microTest = (await addMicroTest(owner.id, campaign.id, {
    title: "Inscription",
    instructions: null,
    estimatedMinutes: 5,
  }))!;
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: `6${Date.now()}${Math.random()}`,
      displayName: "Alice",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: microTest.id,
      scheduledAt: new Date(),
      status: "SENT",
      sentAt: new Date(),
    },
  });
  return { owner, campaign, microTest, campaignId: campaign.id, assignmentId: assignment.id };
}

/** Enregistre une réponse comme le bot : avec la copie de la question telle qu'elle est. */
async function answer(assignmentId: string, questionId: string, value: unknown) {
  const q = await prisma.question.findUniqueOrThrow({ where: { id: questionId } });
  // Un assignment ne répond qu'une fois à une question : un nouveau testeur par réponse.
  const base = await prisma.assignment.findUniqueOrThrow({ where: { id: assignmentId } });
  const tester = await prisma.tester.create({
    data: {
      campaignId: (await prisma.tester.findUniqueOrThrow({ where: { id: base.testerId } }))
        .campaignId,
      discordUserId: `7${Date.now()}${Math.random()}`,
      displayName: "T",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: base.microTestId,
      scheduledAt: new Date(),
      status: "SENT",
      sentAt: new Date(),
    },
  });
  await prisma.answer.create({
    data: {
      assignmentId: assignment.id,
      questionId,
      questionSnapshot: questionSnapshot(q),
      value: value as never,
      channel: "DISCORD",
    },
  });
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("getCampaignResults", () => {
  it("agrège par question et distingue les versions d'une question modifiée", async () => {
    const { owner, campaignId, microTest, assignmentId } = await setup();
    const rating = (await addQuestion(owner.id, microTest.id, {
      type: "RATING",
      prompt: "Facile ?",
      options: null,
      required: true,
    }))!;
    const device = (await addQuestion(owner.id, microTest.id, {
      type: "SINGLE",
      prompt: "Votre téléphone ?",
      options: ["iPhone", "Android"],
      required: true,
    }))!;
    await answer(assignmentId, rating.id, 4);
    await answer(assignmentId, rating.id, 2);
    await answer(assignmentId, device.id, "iPhone");
    // Le micro-test a été envoyé : modifier la question crée la version 2.
    await updateQuestion(owner.id, device.id, {
      type: "SINGLE",
      prompt: "Votre appareil ?",
      options: ["iPhone", "Android", "Tablette"],
      required: true,
    });
    await answer(assignmentId, device.id, "Tablette");

    const results = await getCampaignResults(owner.id, campaignId);
    const [mt] = results!.microTests;
    expect(mt?.questions.map((q) => q.prompt)).toEqual(["Facile ?", "Votre appareil ?"]);

    const [r, d] = mt!.questions;
    expect(r?.versions).toHaveLength(1);
    expect(r?.versions[0]?.result).toMatchObject({ kind: "RATING", answered: 2, mean: 3 });

    expect(d?.version).toBe(2);
    expect(d?.versions.map((v) => [v.snapshot.version, v.snapshot.prompt, v.result.total])).toEqual(
      [
        [2, "Votre appareil ?", 1],
        [1, "Votre téléphone ?", 1],
      ],
    );
    expect(results?.answerCount).toBe(4);
  });

  it("garde une question archivée qui a des réponses, après les questions actives", async () => {
    const { owner, campaignId, microTest, assignmentId } = await setup();
    const old = (await addQuestion(owner.id, microTest.id, {
      type: "YESNO",
      prompt: "Ancienne ?",
      options: null,
      required: true,
    }))!;
    await addQuestion(owner.id, microTest.id, {
      type: "TEXT",
      prompt: "Nouvelle ?",
      options: null,
      required: false,
    });
    await answer(assignmentId, old.id, true);
    await removeQuestion(owner.id, old.id);

    const [mt] = (await getCampaignResults(owner.id, campaignId))!.microTests;
    expect(mt?.questions.map((q) => [q.prompt, q.archived, q.versions.length])).toEqual([
      ["Nouvelle ?", false, 0],
      ["Ancienne ?", true, 1],
    ]);
  });

  it("ne montre rien de la campagne d'un autre porteur", async () => {
    const { campaignId } = await setup();
    const other = await setup();
    expect(await getCampaignResults(other.owner.id, campaignId)).toBeNull();
  });
});
