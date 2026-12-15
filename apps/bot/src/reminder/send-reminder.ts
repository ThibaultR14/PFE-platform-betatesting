import {
  OPEN_ASSIGNMENT_STATUSES,
  hoursBetween,
  microTestStep,
  nextQuestion,
  nextReminder,
  nextReminderStep,
  type ReminderNumber,
} from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { deliverEmail, emailRecipient } from "../email/deliver";
import { emailLinks } from "../email/links";
import type { EmailSender } from "../email/sender";
import { buildReminderEmail } from "../email/tester-emails";
import { planNextAssignment } from "../microtest/next-assignment";
import { testerWebLink, type WebLinkConfig } from "../microtest/web-link";
import { deliverDm, dmRecipient, type DeliverDeps } from "../outbound";
import { buildReminderMessage } from "./message";

export interface SendReminderDeps extends WebLinkConfig, DeliverDeps {
  /** Pour les testeurs par email (#107). */
  email: EmailSender;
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
 * 1re après le message des documents (#84), ou une suivante après une réponse. Un testeur par email
 * (#107) reçoit le lien vers la page du micro-test à la place de la question.
 *
 * Elle peut être rejouée sans doublon : elle relit l'assignment et n'envoie la relance n que si
 * les n − 1 précédentes sont parties et pas celle-ci (`core.nextReminder`), puis la marque envoyée
 * par une mise à jour conditionnelle. Elle ne vérifie pas les délais : le scheduler l'a fait, et
 * « Relancer maintenant » (porteur) les ignore exprès.
 * Une erreur passagère (réseau, Discord indisponible, limite de débit) est journalisée puis
 * relancée, pour que pg-boss réessaie ; un refus de Discord (4xx) est un échec définitif
 * (`deliverDm`).
 */
export async function sendReminder(
  { prisma, dm, email, jobs, webUrl, testerLinkSecret }: SendReminderDeps,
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
      tester: {
        select: {
          id: true,
          status: true,
          channel: true,
          discordUserId: true,
          email: true,
          displayName: true,
        },
      },
      microTest: {
        select: {
          id: true,
          title: true,
          campaignId: true,
          campaign: {
            select: {
              name: true,
              // Pour le rang du micro-test dans le rappel (#100).
              microTests: { select: { id: true, position: true, archivedAt: true } },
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
  const about = {
    reminderNumber,
    title: microTest.title,
    campaignName: campaign.name,
    step: microTestStep(campaign.microTests, microTest.id),
    hoursBeforeInactive: inactiveStep ? hoursBetween(now, inactiveStep.dueAt) : 0,
  };
  const markReminded = () => [
    prisma.assignment.updateMany({
      where: {
        id: assignmentId,
        reminderCount: reminderNumber - 1,
        status: { in: [...OPEN_ASSIGNMENT_STATUSES] },
      },
      data: { reminderCount: reminderNumber, lastReminderAt: now },
    }),
  ];

  if (tester.channel === "EMAIL") {
    const links = await emailLinks({ webUrl, testerLinkSecret }, tester.id, now);
    const content = buildReminderEmail({
      ...about,
      testerName: tester.displayName,
      answerUrl: await links.microTest(assignmentId),
      links,
    });
    // Après une reprise, le compteur repart à zéro : la date de la relance précédente distingue
    // cette relance 1 de celle d'avant la pause.
    const previous = assignment.lastReminderAt?.getTime() ?? 0;
    await deliverEmail({ prisma, email }, emailRecipient(tester), "REMINDER", content, {
      idempotencyKey: `reminder/${assignmentId}/${reminderNumber}/${previous}`,
      onSent: markReminded,
    });
    return "sent";
  }

  const message = buildReminderMessage({
    ...about,
    assignmentId,
    question: step.question,
    number: step.number,
    count: step.count,
    webLink: await testerWebLink({ webUrl, testerLinkSecret }, tester.id, assignmentId, now),
  });

  const outcome = await deliverDm({ prisma, dm, jobs }, dmRecipient(tester), "REMINDER", message, {
    onSent: markReminded,
  });
  return outcome === "unreachable" ? "unreachable" : "sent";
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
