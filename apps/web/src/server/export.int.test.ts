import { CSV_BOM, questionSnapshot } from "@microbeta/core";
import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { exportCampaignAnswers } from "./export";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";
import { addQuestion } from "./questions";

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
    name: "Appli de covoiturage étudiant",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
  return { owner, campaign };
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("exportCampaignAnswers", () => {
  it("une ligne par réponse, question telle que posée, sans l'email du testeur", async () => {
    const { owner, campaign } = await setup();
    const mt = (await addMicroTest(owner.id, campaign.id, {
      title: "Inscription",
      instructions: null,
      estimatedMinutes: 5,
    }))!;
    const q = (await addQuestion(owner.id, mt.id, {
      type: "TEXT",
      prompt: "Une remarque ?",
      options: null,
      required: false,
    }))!;
    const tester = await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: `9${Date.now()}`,
        displayName: "Chloé",
        email: "chloe@example.com",
        source: "INVITE_LINK",
        status: "ACTIVE",
      },
    });
    const assignment = await prisma.assignment.create({
      data: {
        testerId: tester.id,
        microTestId: mt.id,
        scheduledAt: new Date(),
        status: "SENT",
        sentAt: new Date(),
      },
    });
    const question = await prisma.question.findUniqueOrThrow({ where: { id: q.id } });
    await prisma.answer.create({
      data: {
        assignmentId: assignment.id,
        questionId: q.id,
        questionSnapshot: questionSnapshot(question),
        value: "Trop de champs; et lent",
        channel: "WEB",
        createdAt: new Date("2026-12-05T13:03:00Z"),
      },
    });
    // Modifiée après la réponse : l'export garde l'énoncé d'origine.
    await prisma.question.update({ where: { id: q.id }, data: { prompt: "Nouvel énoncé ?" } });

    const result = await exportCampaignAnswers(
      owner.id,
      campaign.id,
      new Date("2026-12-05T20:00:00Z"),
    );
    expect(result?.fileName).toBe("reponses-appli-de-covoiturage-etudiant-2026-12-05.csv");
    expect(result?.rowCount).toBe(1);
    const lines = result!.csv.split("\r\n");
    expect(lines[0]?.startsWith(CSV_BOM)).toBe(true);
    expect(lines[1]).toBe(
      'Chloé;Inscription;Une remarque ?;Texte libre;1;"Trop de champs; et lent";;Page web;2026-12-05 14:03',
    );
    expect(result!.csv).not.toContain("chloe@example.com");
  });

  it("une campagne sans réponse donne les en-têtes seulement ; celle d'un autre porteur, rien", async () => {
    const { owner, campaign } = await setup();
    const result = await exportCampaignAnswers(owner.id, campaign.id);
    expect(result?.rowCount).toBe(0);
    expect(result?.csv.split("\r\n").filter(Boolean)).toHaveLength(1);

    const other = await setup();
    expect(await exportCampaignAnswers(other.owner.id, campaign.id)).toBeNull();
  });
});
