import { mayContact } from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { DmUnavailableError, errorText, type DmSender } from "../messaging";
import { buildReplyMessage } from "./message";

export interface SendReplyDeps {
  prisma: PrismaClient;
  dm: DmSender;
}

/**
 * Ce qu'a fait la tâche :
 * - `sent` : réponse envoyée, `replySentAt` posé ;
 * - `unreachable` : Discord refuse le message privé (enregistré en échec, sans nouvel essai) ;
 * - les autres valeurs : rien n'est envoyé, et c'est normal (tâche rejouée, testeur supprimé ou
 *   désinscrit…).
 */
export type SendReplyOutcome =
  "sent" | "unreachable" | "unknownQuestion" | "alreadySent" | "notAnswered" | "notContactable";

/**
 * Tâche `reply` : envoie au testeur, en message privé, la réponse du porteur à sa question.
 * Elle peut être rejouée sans doublon : elle relit la question et n'envoie rien si la réponse est
 * déjà partie (`replySentAt`). `replySentAt` est posé après l'envoi : si le bot tombe entre les
 * deux, mieux vaut un doublon qu'une réponse perdue.
 * Une erreur passagère (réseau, Discord indisponible) est relancée, pour que pg-boss réessaie.
 */
export async function sendReply(
  { prisma, dm }: SendReplyDeps,
  testerQuestionId: string,
  now: Date = new Date(),
): Promise<SendReplyOutcome> {
  const question = await prisma.testerQuestion.findUnique({
    where: { id: testerQuestionId },
    select: {
      body: true,
      reply: true,
      status: true,
      replySentAt: true,
      tester: {
        select: {
          id: true,
          status: true,
          discordUserId: true,
          campaign: { select: { name: true, owner: { select: { name: true } } } },
        },
      },
    },
  });

  // Testeur supprimé (#67) : ses questions sont parties avec lui.
  if (!question) return "unknownQuestion";
  if (question.replySentAt) return "alreadySent";
  if (question.status !== "ANSWERED" || question.reply === null) return "notAnswered";
  const { tester } = question;
  if (!mayContact(tester.status, "REPLY")) return "notContactable";

  const message = buildReplyMessage({
    testerId: tester.id,
    testerStatus: tester.status,
    campaignName: tester.campaign.name,
    ownerName: tester.campaign.owner.name,
    question: question.body,
    reply: question.reply,
  });

  try {
    await dm.send(tester.discordUserId, message);
  } catch (error) {
    const failed = prisma.outboundMessage.create({
      data: { testerId: tester.id, kind: "REPLY", status: "FAILED", error: errorText(error) },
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
    prisma.testerQuestion.updateMany({
      where: { id: testerQuestionId, replySentAt: null },
      data: { replySentAt: now },
    }),
    prisma.outboundMessage.create({ data: { testerId: tester.id, kind: "REPLY", status: "SENT" } }),
  ]);
  return "sent";
}
