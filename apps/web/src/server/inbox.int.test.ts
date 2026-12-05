import { createPrismaClient } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { listInbox, openQuestionCount, replyToQuestion } from "./inbox";
import { upsertOwner } from "./owner";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function owner() {
  const o = await upsertOwner({
    discordId: `2${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(o.id);
  return o;
}

async function campaign(ownerId: string, name = "Covoit") {
  return createCampaign(ownerId, {
    name,
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
}

async function question(campaignId: string, body: string, minutesAgo = 0) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `3${Date.now()}${Math.random()}`,
      displayName: "Bob",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  return prisma.testerQuestion.create({
    data: { testerId: tester.id, body, createdAt: new Date(Date.now() - minutesAgo * 60_000) },
  });
}

function recordingJobs(fail = false) {
  const sent: { name: string; data: object }[] = [];
  const jobs: JobSender = {
    async send(name, data) {
      if (fail) throw new Error("pg-boss indisponible");
      sent.push({ name, data });
      return "id";
    },
  };
  return { jobs, sent };
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("replyToQuestion", () => {
  it("passe la question en ANSWERED et envoie exactement une tâche reply", async () => {
    const o = await owner();
    const c = await campaign(o.id);
    const q = await question(c.id, "Faut-il un vrai permis ?");
    const { jobs, sent } = recordingJobs();

    expect(await replyToQuestion(o.id, q.id, "Oui, le permis B.", jobs)).toBe("replied");
    expect(await prisma.testerQuestion.findUniqueOrThrow({ where: { id: q.id } })).toMatchObject({
      status: "ANSWERED",
      reply: "Oui, le permis B.",
    });
    expect(sent).toEqual([{ name: "reply", data: { testerQuestionId: q.id } }]);
  });

  it("double envoi du formulaire : une seule réponse, une seule tâche", async () => {
    const o = await owner();
    const c = await campaign(o.id);
    const q = await question(c.id, "?");
    const { jobs, sent } = recordingJobs();

    const results = await Promise.all([
      replyToQuestion(o.id, q.id, "Première", jobs),
      replyToQuestion(o.id, q.id, "Seconde", jobs),
    ]);
    expect(results.sort()).toEqual(["alreadyAnswered", "replied"]);
    expect(sent).toHaveLength(1);
  });

  it("un porteur ne peut pas répondre à la question d'une autre campagne", async () => {
    const o = await owner();
    const q = await question((await campaign(o.id)).id, "?");
    const other = await owner();
    const { jobs, sent } = recordingJobs();

    expect(await replyToQuestion(other.id, q.id, "Pirate", jobs)).toBe("notFound");
    expect((await prisma.testerQuestion.findUniqueOrThrow({ where: { id: q.id } })).status).toBe(
      "OPEN",
    );
    expect(sent).toEqual([]);
  });

  it("si la tâche ne part pas, la question repasse en attente", async () => {
    const o = await owner();
    const q = await question((await campaign(o.id)).id, "?");
    await expect(
      replyToQuestion(o.id, q.id, "Réponse", recordingJobs(true).jobs),
    ).rejects.toThrow();
    expect(await prisma.testerQuestion.findUniqueOrThrow({ where: { id: q.id } })).toMatchObject({
      status: "OPEN",
      reply: null,
      repliedAt: null,
    });
  });
});

describe("listInbox", () => {
  it("ne montre que les questions des campagnes du porteur, avec filtres", async () => {
    const o = await owner();
    const c1 = await campaign(o.id, "Covoit");
    const c2 = await campaign(o.id, "Agenda");
    const recent = await question(c1.id, "Récente", 1);
    const old = await question(c1.id, "Ancienne", 30);
    const other = await question(c2.id, "Autre campagne", 5);
    const answered = await question(c1.id, "Déjà répondue", 60);
    await replyToQuestion(o.id, answered.id, "Voilà", recordingJobs().jobs);
    // Un autre porteur, avec ses propres questions.
    const stranger = await owner();
    await question((await campaign(stranger.id)).id, "Pas pour Léa");

    const ids = async (opts: Parameters<typeof listInbox>[1]) =>
      (await listInbox(o.id, opts)).map((q) => q.body);
    // En attente par défaut, les plus anciennes d'abord.
    expect(await ids({})).toEqual(["Ancienne", "Autre campagne", "Récente"]);
    expect(await ids({ campaignId: c1.id })).toEqual(["Ancienne", "Récente"]);
    expect(await ids({ state: "answered" })).toEqual(["Déjà répondue"]);
    expect(await ids({ state: "all", campaignId: c1.id })).toEqual([
      "Ancienne",
      "Récente",
      "Déjà répondue",
    ]);
    expect(await openQuestionCount(o.id)).toBe(3);

    // Filtre sur la campagne d'un autre porteur : rien.
    const strangerCampaign = await prisma.campaign.findFirstOrThrow({
      where: { ownerId: stranger.id },
    });
    expect(await ids({ campaignId: strangerCampaign.id, state: "all" })).toEqual([]);
    expect((await listInbox(stranger.id, { state: "all" })).map((q) => q.body)).toEqual([
      "Pas pour Léa",
    ]);
    expect([recent.id, old.id, other.id]).toHaveLength(3);
  });
});
