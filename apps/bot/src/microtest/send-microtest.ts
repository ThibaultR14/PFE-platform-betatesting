import { isDue } from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import {
  DmUnavailableError,
  errorText,
  type DmFile,
  type DmMessage,
  type DmSender,
} from "../messaging";
import { planDocuments, type DocumentPlan } from "./documents";
import { buildMicroTestIntroMessage, buildMicroTestMessage, buildQuestionMessage } from "./message";
import { testerWebLink, type WebLinkConfig } from "./web-link";

export interface SendMicroTestDeps extends WebLinkConfig {
  prisma: PrismaClient;
  dm: DmSender;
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
 *
 * Elle peut être rejouée sans doublon : elle relit l'assignment et n'envoie rien s'il n'est plus
 * SCHEDULED, ni si la règle d'envoi (`core.isDue`) ne s'applique plus (testeur en pause entre le
 * tick et l'envoi, campagne en pause…).
 * Une erreur passagère (réseau, Discord indisponible) sur le premier message est relancée, pour
 * que pg-boss réessaie.
 */
export async function sendMicroTest(
  { prisma, dm, webUrl, testerLinkSecret }: SendMicroTestDeps,
  assignmentId: string,
  now: Date = new Date(),
): Promise<SendMicroTestOutcome> {
  const assignment = await prisma.assignment.findUnique({
    where: { id: assignmentId },
    include: {
      tester: { select: { id: true, status: true, consentAt: true, discordUserId: true } },
      microTest: {
        include: {
          campaign: { select: { status: true, deadline: true } },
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

  const webLink = await testerWebLink({ webUrl, testerLinkSecret }, tester.id, assignmentId, now);

  const intro = {
    title: microTest.title,
    instructions: microTest.instructions,
    estimatedMinutes: microTest.estimatedMinutes,
    questionCount: microTest.questions.length,
  };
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

  const deliver = deliverTo({ prisma, dm }, tester);
  if ((await deliver(firstMessage, { retry: true })) === "unreachable") return "unreachable";

  await prisma.$transaction([
    prisma.assignment.updateMany({
      where: { id: assignmentId, status: "SCHEDULED" },
      data: { status: "SENT", sentAt: now, currentQuestionIdx: 0 },
    }),
    prisma.outboundMessage.create({
      data: { testerId: tester.id, kind: "MICROTEST", status: "SENT" },
    }),
  ]);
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
  const outcome = await deliver(question, { retry: false });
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

/**
 * Envoie un message du micro-test au testeur. En cas d'échec, il est journalisé (FAILED) et :
 * - messages privés fermés : le testeur ACTIVE passe UNREACHABLE (sans ce changement de statut, le
 *   scheduler réessaierait chaque minute ; l'email de secours viendra avec #30) ;
 * - erreur passagère : relancée pour que pg-boss réessaie (`retry`), sinon `failed`.
 */
function deliverTo(
  { prisma, dm }: Pick<SendMicroTestDeps, "prisma" | "dm">,
  tester: { id: string; discordUserId: string },
) {
  return async (
    message: DmMessage,
    { retry }: { retry: boolean },
  ): Promise<"sent" | "unreachable" | "failed"> => {
    try {
      await dm.send(tester.discordUserId, message);
      return "sent";
    } catch (error) {
      const failed = prisma.outboundMessage.create({
        data: { testerId: tester.id, kind: "MICROTEST", status: "FAILED", error: errorText(error) },
      });
      if (error instanceof DmUnavailableError) {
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
      if (retry) throw error;
      return "failed";
    }
  };
}
