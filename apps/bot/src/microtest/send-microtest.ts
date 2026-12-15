import { isDue, microTestStep } from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { deliverEmail, emailRecipient } from "../email/deliver";
import { emailLinks } from "../email/links";
import type { EmailSender } from "../email/sender";
import { buildMicroTestEmail } from "../email/tester-emails";
import type { DmFile, DmMessage } from "../messaging";
import { deliverDm, dmRecipient, type DeliverDeps } from "../outbound";
import { planDocuments, type DocumentPlan } from "./documents";
import { buildMicroTestIntroMessage, buildMicroTestMessage, buildQuestionMessage } from "./message";
import { testerWebLink, type WebLinkConfig } from "./web-link";

export interface SendMicroTestDeps extends WebLinkConfig, DeliverDeps {
  /** Pour les testeurs par email (#107). */
  email: EmailSender;
}

/**
 * Ce qu'a fait la tâche :
 * - `sent` : micro-test envoyé, assignment passé en SENT ;
 * - `unreachable` : Discord refuse le message privé, le testeur passe UNREACHABLE (sans nouvel essai) ;
 * - `questionFailed` : micro-test avec documents, l'intro est partie (assignment SENT) mais pas la
 *   première question (erreur passagère, journalisée). Les relances (#26) la reposeront ;
 * - les autres valeurs : rien n'est envoyé, et c'est normal (tâche rejouée, testeur en pause…).
 */
export type SendMicroTestOutcome =
  | "sent"
  | "unreachable"
  | "questionFailed"
  | "unknownAssignment"
  | "alreadySent"
  | "notDue"
  | "noQuestion";

/**
 * Tâche `send-microtest` : envoie l'intro du micro-test et sa première question, avec ses boutons
 * de réponse, au testeur.
 * - Sans document : un seul message, l'intro et la première question.
 * - Avec des documents (#84) : l'intro et les documents (fichiers joints, liens en boutons), puis
 *   la première question dans un second message. L'assignment passe en SENT entre les deux : une
 *   tâche rejouée ne renvoie jamais les documents.
 * - Testeur par email (#107) : un seul email, avec le lien vers la page où sont les documents et les
 *   questions.
 *
 * Elle peut être rejouée sans doublon : elle relit l'assignment et n'envoie rien s'il n'est plus
 * SCHEDULED, ni si la règle d'envoi (`core.isDue`) ne s'applique plus (testeur en pause entre le
 * tick et l'envoi, campagne en pause…).
 * Une erreur passagère (réseau, Discord indisponible, limite de débit) sur le premier message est
 * relancée, pour que pg-boss réessaie ; un refus de Discord (4xx) est un échec définitif
 * (`deliverDm`). Messages privés fermés : le testeur passe UNREACHABLE.
 */
export async function sendMicroTest(
  { prisma, dm, email, jobs, webUrl, testerLinkSecret }: SendMicroTestDeps,
  assignmentId: string,
  now: Date = new Date(),
): Promise<SendMicroTestOutcome> {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      tester: {
        select: {
          id: true,
          status: true,
          consentAt: true,
          channel: true,
          discordUserId: true,
          email: true,
          displayName: true,
        },
      },
      microTest: {
        include: {
          campaign: {
            select: {
              status: true,
              deadline: true,
              name: true,
              // Pour le rang du micro-test dans l'intro (#100).
              microTests: { select: { id: true, position: true, archivedAt: true } },
            },
          },
          questions: {
            where: { archivedAt: null },
            orderBy: [{ position: "asc" }, { id: "asc" }],
          },
          // Sans le contenu des fichiers, lu au moment de l'envoi (`loadFiles`).
          resources: {
            orderBy: [{ position: "asc" }, { id: "asc" }],
            select: {
              id: true,
              kind: true,
              label: true,
              url: true,
              fileName: true,
              sizeBytes: true,
            },
          },
        },
      },
    },
  });

  if (!assignment) return "unknownAssignment";
  if (assignment.status !== "SCHEDULED") return "alreadySent";
  const { tester, microTest } = assignment;
  if (!isDue({ ...assignment, campaign: microTest.campaign }, now)) return "notDue";
  const [first] = microTest.questions;
  if (!first) return "noQuestion";

  // Avec la ligne `OutboundMessage`, dans la même transaction : le micro-test est remis.
  const markSent = () => [
    prisma.assignment.updateMany({
      where: { id: assignmentId, status: "SCHEDULED" },
      data: { status: "SENT" as const, sentAt: now, currentQuestionIdx: 0 },
    }),
  ];

  const intro = {
    title: microTest.title,
    campaignName: microTest.campaign.name,
    step: microTestStep(microTest.campaign.microTests, microTest.id),
    instructions: microTest.instructions,
    estimatedMinutes: microTest.estimatedMinutes,
    questionCount: microTest.questions.length,
  };
  if (tester.channel === "EMAIL") {
    const links = await emailLinks({ webUrl, testerLinkSecret }, tester.id, now);
    const content = buildMicroTestEmail({
      ...intro,
      testerName: tester.displayName,
      documentCount: microTest.resources.length,
      answerUrl: await links.microTest(assignmentId),
      links,
    });
    await deliverEmail({ prisma, email }, emailRecipient(tester), "MICROTEST", content, {
      idempotencyKey: `microtest/${assignmentId}`,
      onSent: markSent,
    });
    return "sent";
  }

  const webLink = await testerWebLink({ webUrl, testerLinkSecret }, tester.id, assignmentId, now);
  const hasDocuments = microTest.resources.length > 0;

  let firstMessage: DmMessage;
  if (hasDocuments) {
    const plan = planDocuments(microTest.resources, webLink);
    firstMessage = buildMicroTestIntroMessage({
      ...intro,
      documents: {
        files: await loadFiles(prisma, plan),
        buttons: plan.buttons,
        unavailable: plan.unavailable,
      },
    });
  } else {
    firstMessage = buildMicroTestMessage({ ...intro, assignmentId, question: first, webLink });
  }

  const recipient = dmRecipient(tester);
  const sent = await deliverDm({ prisma, dm, jobs }, recipient, "MICROTEST", firstMessage, {
    onSent: markSent,
  });
  if (sent === "unreachable") return "unreachable";
  if (!hasDocuments) return "sent";

  // L'assignment est déjà SENT : rejouer la tâche n'enverrait rien, inutile de la relancer.
  const question = buildQuestionMessage({
    assignmentId,
    question: first,
    number: 1,
    count: microTest.questions.length,
    webLink,
    webHint: true,
  });
  const outcome = await deliverDm({ prisma, dm, jobs }, recipient, "MICROTEST", question, {
    retry: false,
  });
  return outcome === "failed" ? "questionFailed" : outcome;
}

/** Contenu des fichiers à joindre, lu un par un. Un fichier supprimé entre-temps est ignoré. */
async function loadFiles(prisma: PrismaClient, plan: DocumentPlan): Promise<DmFile[]> {
  const files: DmFile[] = [];
  for (const { resourceId, fileName } of plan.attachments) {
    const file = await prisma.microTestFile.findUnique({
      where: { resourceId },
      select: { data: true },
    });
    if (file) files.push({ name: fileName, data: file.data });
  }
  return files;
}
