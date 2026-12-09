import {
  OPEN_ASSIGNMENT_STATUSES,
  hoursBetween,
  nextQuestion,
  nextReminder,
  nextReminderStep,
  type ReminderNumber,
} from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { DmUnavailableError, errorText, type DmSender } from "../messaging";
import { planNextAssignment } from "../microtest/next-assignment";
import { testerWebLink, type WebLinkConfig } from "../microtest/web-link";
import { buildReminderMessage } from "./message";

export interface SendReminderDeps extends WebLinkConfig {
  prisma: PrismaClient;
  dm: DmSender;
}

/**
 * Ce qu'a fait la tâche :
 * - `sent` : relance envoyée, `reminderCount` et `lastReminderAt` mis à jour ;
 * - `unreachable` : Discord refuse le message privé, le testeur passe UNREACHABLE (sans nouvel essai) ;
 * - `completed` : il ne restait aucune question (archivées depuis l'envoi), le micro-test est
 *   terminé et le suivant planifié, sans message ;
 * - les autres valeurs : rien n'est envoyé, et c'est normal :
 *   - `unknownAssignment` : testeur supprimé entre-temps (#67) ;
 *   - `notOpen` : micro-test terminé entre-temps ;
 *   - `alreadySent` : tâche rejouée, cette relance est déjà partie ;
 *   - `outOfOrder` : la relance précédente n'est pas partie (tâche d'avant une reprise, qui a remis
 *     le compteur à zéro) ;
 *   - `testerUnavailable` / `campaignClosed` : testeur en pause, inactif, désinscrit…, ou campagne
 *     en pause, terminée, date limite passée.
 */
export type SendReminderOutcome =
  | "sent"
  | "unreachable"
  | "completed"
  | "unknownAssignment"
  | "notOpen"
  | "alreadySent"
  | "outOfOrder"
  | "testerUnavailable"
  | "campaignClosed";

/**
 * Tâche `reminder` : relance un testeur pour le micro-test en cours, en reposant la question en
 * cours (la première sans réponse). Elle couvre aussi les questions qui n'ont pas pu partir : la
 * 1re après le message des documents (#84), ou une suivante après une réponse.
 *
 * Elle peut être rejouée sans doublon : elle relit l'assignment et n'envoie la relance n que si
 * les n − 1 précédentes sont parties et pas celle-ci (`core.nextReminder`), puis la marque envoyée
 * par une mise à jour conditionnelle. Elle ne vérifie pas les délais : le scheduler l'a fait, et
 * « Relancer maintenant » (porteur) les ignore exprès.
 * Une erreur passagère (réseau, Discord indisponible) est journalisée puis relancée, pour que
 * pg-boss réessaie.
 */
export async function sendReminder(
  { prisma, dm, webUrl, testerLinkSecret }: SendReminderDeps,
  { assignmentId, reminderNumber }: { assignmentId: string; reminderNumber: ReminderNumber },
  now: Date = new Date(),
): Promise<SendReminderOutcome> {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    select: {
      status: true,
      sentAt: true,
      reminderCount: true,
      lastReminderAt: true,
      tester: { select: { id: true, status: true, discordUserId: true } },
      microTest: {
        select: {
          title: true,
          campaignId: true,
          campaign: {
            select: {
              name: true,
              status: true,
              deadline: true,
              cadenceHours: true,
              reminder1Hours: true,
              reminder2Hours: true,
            },
          },
          questions: {
            where: { archivedAt: null },
            orderBy: [{ position: "asc" }, { id: "asc" }],
          },
        },
      },
      answers: { select: { questionId: true, createdAt: true } },
    },
  });
  if (!assignment) return "unknownAssignment";
  const { tester, microTest, answers } = assignment;
  const { campaign } = microTest;

  const allowed = nextReminder(assignment, campaign, now);
  if (!allowed.ok) return allowed.reason === "maxReached" ? "alreadySent" : allowed.reason;
  if (allowed.reminderNumber > reminderNumber) return "alreadySent";
  if (allowed.reminderNumber < reminderNumber) return "outOfOrder";

  const step = nextQuestion(microTest.questions, new Set(answers.map((a) => a.questionId)));
  if (!step) {
    await completeWithoutQuestion(prisma, {
      assignmentId,
      testerId: tester.id,
      campaignId: microTest.campaignId,
      cadenceHours: campaign.cadenceHours,
      questionCount: microTest.questions.length,
      now,
    });
    return "completed";
  }

  // Relance 2 : délai avant le passage en inactif, compté à partir de cette relance.
  const lastAnswerAt = latestDate(answers.map((a) => a.createdAt));
  const inactiveStep = nextReminderStep(
    { sentAt: assignment.sentAt, reminderCount: 2, lastReminderAt: now, lastAnswerAt },
    campaign,
  );
  const message = buildReminderMessage({
    reminderNumber,
    assignmentId,
    title: microTest.title,
    campaignName: campaign.name,
    question: step.question,
    number: step.number,
    count: step.count,
    webLink: await testerWebLink({ webUrl, testerLinkSecret }, tester.id, assignmentId, now),
    hoursBeforeInactive: inactiveStep ? hoursBetween(now, inactiveStep.dueAt) : 0,
  });

  try {
    await dm.send(tester.discordUserId, message);
  } catch (error) {
    const failed = prisma.outboundMessage.create({
      data: { testerId: tester.id, kind: "REMINDER", status: "FAILED", error: errorText(error) },
    });
    if (error instanceof DmUnavailableError) {
      // Même règle que `send-microtest` : Discord refuse ses messages privés, il est injoignable.
      await prisma.$transaction([
        failed,
        prisma.tester.updateMany({
          where: { id: tester.id, status: "ACTIVE" },
          data: { status: "UNREACHABLE" },
        }),
      ]);
      return "unreachable";
    }
    await failed;
    throw error;
  }

  await prisma.$transaction([
    prisma.assignment.updateMany({
      where: {
        id: assignmentId,
        reminderCount: reminderNumber - 1,
        status: { in: [...OPEN_ASSIGNMENT_STATUSES] },
      },
      data: { reminderCount: reminderNumber, lastReminderAt: now },
    }),
    prisma.outboundMessage.create({
      data: { testerId: tester.id, kind: "REMINDER", status: "SENT" },
    }),
  ]);
  return "sent";
}

/**
 * Termine un micro-test dont toutes les questions restantes ont été archivées après l'envoi, et
 * planifie le suivant, comme une dernière réponse (`recordAnswer`). Sans cela, le scheduler
 * replacerait une relance chaque minute. Conditionnel : une réponse arrivée entre-temps gagne.
 */
async function completeWithoutQuestion(
  prisma: PrismaClient,
  params: {
    assignmentId: string;
    testerId: string;
    campaignId: string;
    cadenceHours: number;
    questionCount: number;
    now: Date;
  },
): Promise<void> {
  const { assignmentId, testerId, campaignId, cadenceHours, questionCount, now } = params;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.assignment.updateMany({
      where: { id: assignmentId, status: { in: [...OPEN_ASSIGNMENT_STATUSES] } },
      data: { status: "COMPLETED", completedAt: now, currentQuestionIdx: questionCount },
    });
    if (count > 0) {
      await planNextAssignment(tx, { testerId, campaignId, from: now, cadenceHours });
    }
  });
}

function latestDate(dates: readonly Date[]): Date | null {
  return dates.reduce<Date | null>(
    (max, date) => (max === null || date.getTime() > max.getTime() ? date : max),
    null,
  );
}
