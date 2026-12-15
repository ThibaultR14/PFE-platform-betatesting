import { mayContact } from "@microbeta/core";
import { deliverEmail, emailRecipient } from "../email/deliver";
import { emailLinks } from "../email/links";
import type { EmailSender } from "../email/sender";
import { buildReplyEmail } from "../email/tester-emails";
import type { WebLinkConfig } from "../microtest/web-link";
import { deliverDm, dmRecipient, type DeliverDeps } from "../outbound";
import { buildReplyMessage } from "./message";

export interface SendReplyDeps extends WebLinkConfig, DeliverDeps {
  /** Pour les testeurs par email (#107). */
  email: EmailSender;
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
 * Tâche `reply` : envoie au testeur, en message privé ou par email, la réponse du porteur à sa question.
 * Elle peut être rejouée sans doublon : elle relit la question et n'envoie rien si la réponse est
 * déjà partie (`replySentAt`). `replySentAt` est posé après l'envoi : si le bot tombe entre les
 * deux, mieux vaut un doublon qu'une réponse perdue.
 * Une erreur passagère (réseau, Discord indisponible, limite de débit) est relancée, pour que
 * pg-boss réessaie ; un refus de Discord (4xx) est un échec définitif (`deliverDm`).
 */
export async function sendReply(
  { prisma, dm, email, jobs, webUrl, testerLinkSecret }: SendReplyDeps,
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
          channel: true,
          discordUserId: true,
          email: true,
          displayName: true,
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

  const about = {
    campaignName: tester.campaign.name,
    ownerName: tester.campaign.owner.name,
    question: question.body,
    reply: question.reply,
  };
  const markDelivered = () => [
    prisma.testerQuestion.updateMany({
      where: { id: testerQuestionId, replySentAt: null },
      data: { replySentAt: now },
    }),
  ];

  if (tester.channel === "EMAIL") {
    const content = buildReplyEmail({
      ...about,
      testerName: tester.displayName,
      links: await emailLinks({ webUrl, testerLinkSecret }, tester.id, now),
    });
    await deliverEmail({ prisma, email }, emailRecipient(tester), "REPLY", content, {
      idempotencyKey: `reply/${testerQuestionId}`,
      onSent: markDelivered,
    });
    return "sent";
  }

  const message = buildReplyMessage({
    ...about,
    testerId: tester.id,
    testerStatus: tester.status,
  });

  const outcome = await deliverDm({ prisma, dm, jobs }, dmRecipient(tester), "REPLY", message, {
    onSent: markDelivered,
  });
  return outcome === "unreachable" ? "unreachable" : "sent";
}
