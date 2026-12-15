import { durationSummary, mayContact, mayResendConfirmation } from "@microbeta/core";
import { deliverEmail, emailRecipient } from "../email/deliver";
import { emailLinks } from "../email/links";
import type { EmailSender } from "../email/sender";
import { buildConfirmationEmail } from "../email/tester-emails";
import type { WebLinkConfig } from "../microtest/web-link";
import { deliverDm, dmRecipient, type DeliverDeps } from "../outbound";
import { buildWelcomeMessage } from "./message";

export interface SendWelcomeDeps extends DeliverDeps, WebLinkConfig {
  /** Pour les testeurs par email (#107). */
  email: EmailSender;
}

/**
 * Ce qu'a fait la tâche :
 * - `sent` : message envoyé ;
 * - `unreachable` : Discord refuse le message privé (enregistré en échec, sans nouvel essai) ;
 * - les autres valeurs : rien n'est envoyé, et c'est normal (tâche rejouée, testeur parti…).
 */
export type SendWelcomeOutcome =
  "sent" | "unreachable" | "unknownTester" | "notInvited" | "campaignNotActive" | "alreadySent";

/**
 * Tâche `send-welcome` : envoie au testeur le message d'accueil avec le bouton d'accord, ou le mail
 * de confirmation s'il a choisi l'email (#107).
 * Elle peut être rejouée sans doublon : elle relit l'état en BDD et ne renvoie rien si l'accueil
 * est déjà parti ou si le testeur n'est plus en attente d'accord. Le mail de confirmation peut être
 * redemandé (perdu, classé en indésirable) : `core.mayResendConfirmation` en limite le nombre.
 * Une erreur passagère (réseau, Discord indisponible, limite de débit) est relancée, pour que
 * pg-boss réessaie ; un refus de Discord (4xx) est un échec définitif (`deliverDm`).
 */
export async function sendWelcome(
  { prisma, dm, email, jobs, webUrl, testerLinkSecret }: SendWelcomeDeps,
  testerId: string,
  now: Date = new Date(),
): Promise<SendWelcomeOutcome> {
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    include: {
      campaign: {
        include: {
          owner: { select: { name: true } },
          microTests: { where: { archivedAt: null } },
        },
      },
      outboundMessages: {
        where: { kind: "WELCOME", status: "SENT" },
        select: { createdAt: true },
      },
    },
  });

  if (!tester) return "unknownTester";
  if (!mayContact(tester.status, "WELCOME") || tester.consentAt !== null) return "notInvited";
  if (tester.campaign.status !== "ACTIVE") return "campaignNotActive";
  const { campaign, outboundMessages: sent } = tester;

  if (tester.channel === "EMAIL") {
    const sentAt = sent.map((message) => message.createdAt);
    if (!mayResendConfirmation(sentAt, now)) return "alreadySent";
    const content = buildConfirmationEmail({
      campaignName: campaign.name,
      ownerName: campaign.owner.name,
      welcomeMessage: campaign.welcomeMessage,
      productUrl: campaign.productUrl,
      duration: durationSummary(campaign.microTests),
      links: await emailLinks({ webUrl, testerLinkSecret }, testerId, now),
    });
    await deliverEmail({ prisma, email }, emailRecipient(tester), "WELCOME", content, {
      idempotencyKey: `welcome/${testerId}/${sent.length + 1}`,
    });
    return "sent";
  }

  if (sent.length > 0) return "alreadySent";
  const message = buildWelcomeMessage({
    testerId: tester.id,
    campaignName: campaign.name,
    ownerName: campaign.owner.name,
    welcomeMessage: campaign.welcomeMessage,
    productUrl: campaign.productUrl,
    duration: durationSummary(campaign.microTests),
    webUrl,
  });

  // Messages privés fermés : pas de changement de statut, le testeur `INVITED` reste en attente.
  const outcome = await deliverDm({ prisma, dm, jobs }, dmRecipient(tester), "WELCOME", message);
  return outcome === "unreachable" ? "unreachable" : "sent";
}
