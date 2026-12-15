import { t } from "@microbeta/i18n";
import {
  createPrismaClient,
  type AssignmentStatus,
  type CampaignStatus,
  type TesterStatus,
} from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { DmUnavailableError, type DmMessage, type DmSender } from "../messaging";
import { recordAnswer } from "../microtest/answer";
import { changeTesterStatus } from "../tester/status";
import { reminderTick } from "./reminder-tick";
import { sendReminder, type SendReminderDeps } from "./send-reminder";
import { discordTester } from "../fake-tester";
import { noEmail } from "../fake-email";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "s".repeat(32);
const WEB_URL = "https://microbeta.app";
const now = new Date("2026-12-09T12:00:00Z");
const HOUR_MS = 60 * 60 * 1000;
const hoursAgo = (h: number) => new Date(now.getTime() - h * HOUR_MS);
const ownerIds: string[] = [];

/**
 * Un testeur qui a donné son accord, et un micro-test de deux questions actives (plus une
 * archivée) qui lui a été envoyé `sentHoursAgo` heures avant `now` (25 h par défaut : relance 1
 * due avec les délais par défaut, 24 h et 72 h). Un second micro-test attend dans le corpus.
 */
async function fixture(
  options: {
    campaignStatus?: CampaignStatus;
    deadline?: Date | null;
    testerStatus?: TesterStatus;
    status?: AssignmentStatus;
    sentHoursAgo?: number;
    reminderCount?: number;
    lastReminderHoursAgo?: number;
  } = {},
) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const owner = await prisma.user.create({ data: { discordId: `owner-${suffix}`, name: "Léa" } });
  ownerIds.push(owner.id);
  const campaign = await prisma.campaign.create({
    data: {
      ownerId: owner.id,
      name: "Appli de covoiturage",
      productDescription: "Covoiturage entre étudiants",
      inviteCode: `TEST-${suffix}`,
      status: options.campaignStatus ?? "ACTIVE",
      deadline: options.deadline ?? null,
    },
  });
  const microTest = await prisma.microTest.create({
    data: {
      campaignId: campaign.id,
      position: 0,
      title: "Publier un trajet",
      estimatedMinutes: 5,
      questions: {
        create: [
          { position: 0, type: "TEXT", prompt: "Ancienne question", archivedAt: hoursAgo(100) },
          { position: 1, type: "RATING", prompt: "Est-ce facile ?" },
          { position: 2, type: "TEXT", prompt: "Qu'est-ce qui t'a bloqué ?" },
        ],
      },
    },
    include: { questions: { orderBy: { position: "asc" } } },
  });
  const nextMicroTest = await prisma.microTest.create({
    data: {
      campaignId: campaign.id,
      position: 1,
      title: "Réserver un trajet",
      estimatedMinutes: 5,
    },
  });
  const tester = discordTester(
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: `3000${suffix.replace(/\D/g, "").slice(0, 14)}`,
        displayName: "Alice",
        source: "GUILD",
        status: options.testerStatus ?? "ACTIVE",
        consentAt: hoursAgo(200),
      },
    }),
  );
  const sentAt = hoursAgo(options.sentHoursAgo ?? 25);
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: microTest.id,
      status: options.status ?? "SENT",
      scheduledAt: sentAt,
      sentAt,
      reminderCount: options.reminderCount ?? 0,
      lastReminderAt:
        options.lastReminderHoursAgo === undefined ? null : hoursAgo(options.lastReminderHoursAgo),
    },
  });
  const [, rating, text] = microTest.questions;
  if (!rating || !text) throw new Error("fixture : questions manquantes");
  return { campaign, microTest, nextMicroTest, tester, assignment, rating, text };
}

/** Réponse à la question de note, `hours` heures avant `now`. */
async function answerRating(
  assignmentId: string,
  question: { id: string; prompt: string },
  hours: number,
) {
  await prisma.answer.create({
    data: {
      assignmentId,
      questionId: question.id,
      questionSnapshot: { prompt: question.prompt },
      value: 4,
      channel: "DISCORD",
      createdAt: hoursAgo(hours),
    },
  });
  await prisma.assignment.update({
    where: { id: assignmentId },
    data: { status: "IN_PROGRESS", currentQuestionIdx: 1 },
  });
}

function fakeDm(impl?: (discordUserId: string, message: DmMessage) => Promise<void>) {
  const send = vi.fn(impl ?? (async () => {}));
  const dm: DmSender = { send };
  return { dm, send };
}

/** Faux pg-boss : retient les tâches placées, et refuse une clé déjà en attente (`exclusive`). */
function fakeJobs() {
  const keys = new Set<string>();
  const sent: { name: string; data: { assignmentId: string; reminderNumber: number } }[] = [];
  const jobs: JobSender = {
    async send(name, data, options) {
      const key = options.singletonKey ?? "";
      if (keys.has(key)) return null;
      keys.add(key);
      sent.push({ name, data: data as { assignmentId: string; reminderNumber: number } });
      return `job-${sent.length}`;
    },
  };
  const remindersFor = (assignmentId: string) =>
    sent
      .filter((job) => job.name === "reminder" && job.data.assignmentId === assignmentId)
      .map((job) => job.data.reminderNumber);
  return { jobs, remindersFor };
}

const deps = (dm: DmSender): SendReminderDeps => ({
  prisma,
  dm,
  jobs: fakeJobs().jobs,
  webUrl: WEB_URL,
  testerLinkSecret: SECRET,
  email: noEmail,
});

const reminderLog = (testerId: string) =>
  prisma.outboundMessage.findMany({ where: { testerId, kind: "REMINDER" } });

const sentMessage = (send: ReturnType<typeof fakeDm>["send"], call = 0): DmMessage => {
  const message = send.mock.calls[call]?.[1];
  if (!message) throw new Error("aucun message envoyé");
  return message;
};

afterEach(async () => {
  // Supprimer le porteur supprime ses campagnes, testeurs, assignments et journaux d'envoi.
  await prisma.user.deleteMany({ where: { id: { in: ownerIds.splice(0) } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("tâche reminder", () => {
  it("relance 1 : repose la première question d'un micro-test resté sans réponse (cas B11)", async () => {
    const { tester, assignment } = await fixture();
    const { dm, send } = fakeDm();

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
    ).toBe("sent");

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toBe(tester.discordUserId);
    const message = sentMessage(send);
    expect(message.content).toContain(
      t("bot.reminder.first", {
        label: "« Publier un trajet » (1 sur 2)",
        campaignName: "Appli de covoiturage",
      }),
    );
    expect(message.content).toContain(t("bot.microtest.questionHeader", { number: 1, count: 2 }));
    expect(message.content).toContain("Est-ce facile ?");
    // Boutons de note (1 à 5), puis le lien web.
    expect(message.components).toHaveLength(2);

    const updated = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(updated.reminderCount).toBe(1);
    expect(updated.lastReminderAt).toEqual(now);
    expect(updated.status).toBe("SENT");
    expect((await reminderLog(tester.id)).map((m) => m.status)).toEqual(["SENT"]);
  });

  it("repose la question en cours d'un micro-test commencé", async () => {
    const { assignment, rating } = await fixture({ sentHoursAgo: 30 });
    await answerRating(assignment.id, rating, 29);
    const { dm, send } = fakeDm();

    await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now);

    const { content } = sentMessage(send);
    expect(content).toContain(t("bot.microtest.questionHeader", { number: 2, count: 2 }));
    expect(content).toContain("Qu'est-ce qui t'a bloqué ?");
  });

  it("rejouée : n'envoie pas la relance une seconde fois", async () => {
    const { tester, assignment } = await fixture();
    const { dm, send } = fakeDm();
    const payload = { assignmentId: assignment.id, reminderNumber: 1 } as const;

    expect(await sendReminder(deps(dm), payload, now)).toBe("sent");
    expect(await sendReminder(deps(dm), payload, now)).toBe("alreadySent");

    expect(send).toHaveBeenCalledTimes(1);
    expect(await reminderLog(tester.id)).toHaveLength(1);
  });

  it("relance 2 : annonce l'arrêt des envois dans un écart (48 h par défaut)", async () => {
    const { assignment } = await fixture({
      sentHoursAgo: 73,
      reminderCount: 1,
      lastReminderHoursAgo: 49,
    });
    const { dm, send } = fakeDm();

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 2 }, now),
    ).toBe("sent");

    expect(sentMessage(send).content).toContain(
      t("bot.reminder.second", {
        label: "« Publier un trajet » (1 sur 2)",
        campaignName: "Appli de covoiturage",
        delay: t("bot.answer.delay.days", { count: 2 }),
      }),
    );
    const updated = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(updated.reminderCount).toBe(2);
  });

  it("relance 2 avant la relance 1 (tâche d'avant une reprise) : rien ne part", async () => {
    const { assignment } = await fixture();
    const { dm, send } = fakeDm();

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 2 }, now),
    ).toBe("outOfOrder");
    expect(send).not.toHaveBeenCalled();
  });

  it("après les deux relances : rien ne part", async () => {
    const { assignment } = await fixture({ reminderCount: 2, lastReminderHoursAgo: 1 });
    const { dm, send } = fakeDm();

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 2 }, now),
    ).toBe("alreadySent");
    expect(send).not.toHaveBeenCalled();
  });

  it("micro-test terminé entre-temps : pas de relance", async () => {
    const { tester, assignment } = await fixture({ status: "COMPLETED" });
    const { dm, send } = fakeDm();

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
    ).toBe("notOpen");
    expect(send).not.toHaveBeenCalled();
    expect(await reminderLog(tester.id)).toHaveLength(0);
  });

  it("testeur supprimé entre-temps (#67) : rien ne part", async () => {
    const { tester, assignment } = await fixture();
    await prisma.tester.delete({ where: { id: tester.id } });
    const { dm, send } = fakeDm();

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
    ).toBe("unknownAssignment");
    expect(send).not.toHaveBeenCalled();
  });

  it.each(["PAUSED", "INACTIVE", "UNREACHABLE", "OPTED_OUT"] as const)(
    "testeur %s : rien ne part",
    async (testerStatus) => {
      const { assignment } = await fixture({ testerStatus });
      const { dm, send } = fakeDm();

      expect(
        await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
      ).toBe("testerUnavailable");
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("campagne en pause, ou date limite passée : rien ne part", async () => {
    const paused = await fixture({ campaignStatus: "PAUSED" });
    const ended = await fixture({ deadline: hoursAgo(1) });
    const { dm, send } = fakeDm();

    for (const { assignment } of [paused, ended]) {
      expect(
        await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
      ).toBe("campaignClosed");
    }
    expect(send).not.toHaveBeenCalled();
  });

  it("messages privés fermés : le testeur passe UNREACHABLE, sans nouvel essai", async () => {
    const { tester, assignment } = await fixture();
    const { dm } = fakeDm(async (id) => {
      throw new DmUnavailableError(id, "50007 Cannot send messages to this user");
    });

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
    ).toBe("unreachable");

    const after = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
    expect(after.status).toBe("UNREACHABLE");
    const updated = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(updated.reminderCount).toBe(0);
    const log = await reminderLog(tester.id);
    expect(log.map((m) => m.status)).toEqual(["FAILED"]);
    expect(log[0]?.error).toContain("50007");
  });

  it("erreur passagère : journalisée puis relancée, pour que pg-boss réessaie", async () => {
    const { tester, assignment } = await fixture();
    const { dm } = fakeDm(async () => {
      throw new Error("Discord indisponible");
    });

    await expect(
      sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
    ).rejects.toThrow("Discord indisponible");

    const updated = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(updated.reminderCount).toBe(0);
    expect((await reminderLog(tester.id)).map((m) => m.status)).toEqual(["FAILED"]);
    const after = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
    expect(after.status).toBe("ACTIVE");
  });

  it("plus aucune question (archivées après l'envoi) : termine le micro-test, planifie le suivant", async () => {
    const { tester, assignment, microTest, nextMicroTest } = await fixture();
    await prisma.question.updateMany({
      where: { microTestId: microTest.id },
      data: { archivedAt: hoursAgo(2) },
    });
    const { dm, send } = fakeDm();

    expect(
      await sendReminder(deps(dm), { assignmentId: assignment.id, reminderNumber: 1 }, now),
    ).toBe("completed");

    expect(send).not.toHaveBeenCalled();
    const updated = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(updated.status).toBe("COMPLETED");
    const next = await prisma.assignment.findUnique({
      where: { testerId_microTestId: { testerId: tester.id, microTestId: nextMicroTest.id } },
    });
    expect(next?.status).toBe("SCHEDULED");
  });
});

describe("scheduler-tick : relances", () => {
  // La base de test est partagée : on vérifie la présence ou l'absence de NOS assignments,
  // pas le nombre total de tâches.
  it("place la relance 1 quand elle est due, et seulement alors", async () => {
    const due = await fixture({ sentHoursAgo: 25 });
    const early = await fixture({ sentHoursAgo: 23 });
    const { jobs, remindersFor } = fakeJobs();

    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    expect(remindersFor(due.assignment.id)).toEqual([1]);
    expect(remindersFor(early.assignment.id)).toEqual([]);
  });

  it("deux ticks d'affilée : une seule tâche (clé anti-doublon)", async () => {
    const { assignment } = await fixture();
    const { jobs, remindersFor } = fakeJobs();

    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);
    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    expect(remindersFor(assignment.id)).toEqual([1]);
  });

  it("place la relance 2 un écart après la relance 1", async () => {
    const due = await fixture({ sentHoursAgo: 73, reminderCount: 1, lastReminderHoursAgo: 49 });
    const early = await fixture({ sentHoursAgo: 73, reminderCount: 1, lastReminderHoursAgo: 10 });
    const { jobs, remindersFor } = fakeJobs();

    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    expect(remindersFor(due.assignment.id)).toEqual([2]);
    expect(remindersFor(early.assignment.id)).toEqual([]);
  });

  it("ne relance pas un testeur qui vient de répondre", async () => {
    const { assignment, rating } = await fixture({ sentHoursAgo: 30 });
    await answerRating(assignment.id, rating, 2);
    const { jobs, remindersFor } = fakeJobs();

    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    expect(remindersFor(assignment.id)).toEqual([]);
  });

  it("passe le testeur INACTIVE un écart après la relance 2, sans message", async () => {
    const silent = await fixture({ sentHoursAgo: 121, reminderCount: 2, lastReminderHoursAgo: 49 });
    const early = await fixture({ sentHoursAgo: 121, reminderCount: 2, lastReminderHoursAgo: 10 });
    const { jobs, remindersFor } = fakeJobs();

    const result = await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    expect(result.inactive).toBeGreaterThanOrEqual(1);
    const statusOf = async (id: string) =>
      (await prisma.tester.findUniqueOrThrow({ where: { id } })).status;
    expect(await statusOf(silent.tester.id)).toBe("INACTIVE");
    expect(await statusOf(early.tester.id)).toBe("ACTIVE");
    expect(remindersFor(silent.assignment.id)).toEqual([]);
  });

  it("rien pour un testeur en pause, une campagne en pause ou un micro-test terminé", async () => {
    const paused = await fixture({ testerStatus: "PAUSED", sentHoursAgo: 200 });
    const campaignPaused = await fixture({ campaignStatus: "PAUSED", sentHoursAgo: 200 });
    const done = await fixture({ status: "COMPLETED", sentHoursAgo: 200 });
    const inactiveCandidate = await fixture({
      testerStatus: "PAUSED",
      sentHoursAgo: 200,
      reminderCount: 2,
      lastReminderHoursAgo: 100,
    });
    const { jobs, remindersFor } = fakeJobs();

    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    for (const { assignment } of [paused, campaignPaused, done]) {
      expect(remindersFor(assignment.id)).toEqual([]);
    }
    const after = await prisma.tester.findUniqueOrThrow({
      where: { id: inactiveCandidate.tester.id },
    });
    expect(after.status).toBe("PAUSED");
  });
});

describe("retour d'un testeur inactif", () => {
  it("« Reprendre » le repasse ACTIVE et remet ses relances à zéro", async () => {
    const { tester, assignment } = await fixture({
      testerStatus: "INACTIVE",
      sentHoursAgo: 200,
      reminderCount: 2,
      lastReminderHoursAgo: 120,
    });

    const result = await changeTesterStatus(prisma, tester.id, tester.discordUserId, "resume");

    expect(result).toMatchObject({ status: "changed", testerStatus: "ACTIVE" });
    const updated = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(updated.reminderCount).toBe(0);

    // Le cycle repart : la relance 1 repose la question en cours, au lieu d'un passage en
    // inactif à la minute suivante.
    const { jobs, remindersFor } = fakeJobs();
    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);
    expect(remindersFor(assignment.id)).toEqual([1]);
    const after = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
    expect(after.status).toBe("ACTIVE");
  });

  it("une réponse dans Discord le repasse ACTIVE", async () => {
    const { tester, assignment, rating } = await fixture({
      testerStatus: "INACTIVE",
      sentHoursAgo: 200,
      reminderCount: 2,
      lastReminderHoursAgo: 120,
    });

    const result = await recordAnswer(
      prisma,
      {
        assignmentId: assignment.id,
        questionId: rating.id,
        version: rating.version,
        discordUserId: tester.discordUserId,
        input: { kind: "rating", rating: 4 },
      },
      now,
    );

    expect(result.status).toBe("recorded");
    const after = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
    expect(after.status).toBe("ACTIVE");

    // Il vient de répondre : ni relance ni nouveau passage en inactif tout de suite.
    const { jobs, remindersFor } = fakeJobs();
    await reminderTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);
    expect(remindersFor(assignment.id)).toEqual([]);
    const still = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
    expect(still.status).toBe("ACTIVE");
  });

  it("en finissant le micro-test, il reçoit le message de fin d'un testeur actif", async () => {
    const { tester, assignment, rating, text } = await fixture({
      testerStatus: "INACTIVE",
      reminderCount: 2,
      lastReminderHoursAgo: 120,
      sentHoursAgo: 200,
    });
    const request = (
      question: typeof rating,
      input: Parameters<typeof recordAnswer>[1]["input"],
    ) => ({
      assignmentId: assignment.id,
      questionId: question.id,
      version: question.version,
      discordUserId: tester.discordUserId,
      input,
    });

    await recordAnswer(prisma, request(rating, { kind: "rating", rating: 4 }), now);
    const last = await recordAnswer(prisma, request(text, { kind: "text", text: "Rien" }), now);

    expect(last).toMatchObject({
      status: "recorded",
      then: { kind: "completed", testerStatus: "ACTIVE" },
    });
  });
});
