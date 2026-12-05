import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { changeCampaignStatus, updateRhythm } from "./campaign-status";
import { createCampaign, getOwnerCampaign } from "./campaigns";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";
import { addQuestion } from "./questions";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function setup({ deadline = null as Date | null } = {}) {
  const owner = await upsertOwner({
    discordId: `7${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  const campaign = await createCampaign(owner.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline,
    welcomeMessage: null,
  });
  return { owner, campaign };
}

async function microTest(ownerId: string, campaignId: string, title: string, questions: number) {
  const mt = (await addMicroTest(ownerId, campaignId, {
    title,
    instructions: null,
    estimatedMinutes: 5,
  }))!;
  for (let i = 0; i < questions; i++) {
    await addQuestion(ownerId, mt.id, {
      type: "YESNO",
      prompt: `Q${i}`,
      options: null,
      required: true,
    });
  }
  return mt;
}

async function statusOf(ownerId: string, campaignId: string) {
  return (await getOwnerCampaign(ownerId, campaignId))?.status;
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("changeCampaignStatus", () => {
  it("lance, met en pause, reprend puis termine", async () => {
    const { owner, campaign } = await setup();
    await microTest(owner.id, campaign.id, "Inscription", 3);

    for (const [action, expected] of [
      ["launch", "ACTIVE"],
      ["pause", "PAUSED"],
      ["resume", "ACTIVE"],
      ["finish", "DONE"],
    ] as const) {
      expect(await changeCampaignStatus(owner.id, campaign.id, action)).toEqual({
        status: "changed",
        campaignStatus: expected,
      });
      expect(await statusOf(owner.id, campaign.id)).toBe(expected);
    }
    expect(await changeCampaignStatus(owner.id, campaign.id, "resume")).toEqual({
      status: "notAllowed",
      campaignStatus: "DONE",
    });
  });

  it("refuse de lancer une campagne sans micro-test, ou avec un micro-test vide", async () => {
    const { owner, campaign } = await setup();
    expect(await changeCampaignStatus(owner.id, campaign.id, "launch")).toEqual({
      status: "cannotLaunch",
      errors: [{ code: "noMicroTests" }],
    });

    await microTest(owner.id, campaign.id, "Complet", 3);
    await microTest(owner.id, campaign.id, "Vide", 0);
    expect(await changeCampaignStatus(owner.id, campaign.id, "launch")).toEqual({
      status: "cannotLaunch",
      errors: [{ code: "emptyMicroTest", title: "Vide" }],
    });
    expect(await statusOf(owner.id, campaign.id)).toBe("DRAFT");
  });

  it("refuse de lancer après la date limite", async () => {
    const deadline = new Date("2026-12-10T22:59:59Z");
    const { owner, campaign } = await setup({ deadline });
    await microTest(owner.id, campaign.id, "A", 3);
    const after = new Date("2026-12-11T08:00:00Z");
    expect(await changeCampaignStatus(owner.id, campaign.id, "launch", after)).toEqual({
      status: "cannotLaunch",
      errors: [{ code: "deadlinePassed" }],
    });
  });

  it("deux lancements simultanés : un seul passe", async () => {
    const { owner, campaign } = await setup();
    await microTest(owner.id, campaign.id, "A", 3);
    const results = await Promise.all([
      changeCampaignStatus(owner.id, campaign.id, "launch"),
      changeCampaignStatus(owner.id, campaign.id, "launch"),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["changed", "notAllowed"]);
  });

  it("ne touche pas à la campagne d'un autre porteur", async () => {
    const { owner, campaign } = await setup();
    await microTest(owner.id, campaign.id, "A", 3);
    const other = await setup();
    expect(await changeCampaignStatus(other.owner.id, campaign.id, "launch")).toEqual({
      status: "notFound",
    });
    expect(await statusOf(owner.id, campaign.id)).toBe("DRAFT");
  });
});

describe("updateRhythm", () => {
  const rhythm = { cadenceHours: 24, reminder1Hours: 12, reminder2Hours: 36 };

  it("enregistre le rythme, y compris campagne lancée", async () => {
    const { owner, campaign } = await setup();
    const before = await getOwnerCampaign(owner.id, campaign.id);
    expect(before).toMatchObject({ cadenceHours: 48, reminder1Hours: 24, reminder2Hours: 72 });

    expect(await updateRhythm(owner.id, campaign.id, rhythm)).toBe("saved");
    expect(await getOwnerCampaign(owner.id, campaign.id)).toMatchObject(rhythm);

    await microTest(owner.id, campaign.id, "A", 3);
    await changeCampaignStatus(owner.id, campaign.id, "launch");
    expect(await updateRhythm(owner.id, campaign.id, { ...rhythm, cadenceHours: 72 })).toBe(
      "saved",
    );
  });

  it("refuse une campagne terminée ou d'un autre porteur", async () => {
    const { owner, campaign } = await setup();
    await microTest(owner.id, campaign.id, "A", 3);
    await changeCampaignStatus(owner.id, campaign.id, "launch");
    await changeCampaignStatus(owner.id, campaign.id, "finish");
    expect(await updateRhythm(owner.id, campaign.id, rhythm)).toBe("notEditable");

    const other = await setup();
    expect(await updateRhythm(other.owner.id, campaign.id, rhythm)).toBe("notFound");
  });
});
