import {
  OPEN_ASSIGNMENT_STATUSES,
  campaignOver,
  fallbackEmailAssignment,
  fallbackEmailSent,
  mayContact,
} from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { PermanentJobError } from "@microbeta/jobs";
import { errorText } from "../messaging";
import { testerWebLink, type WebLinkConfig } from "../microtest/web-link";
import { buildFallbackEmail } from "./message";
import { EmailRejectedError, type EmailSender } from "./sender";

export interface SendFallbackEmailDeps extends WebLinkConfig {
  prisma: PrismaClient;
  email: EmailSender;
}

/**
 * Ce qu'a fait la tâche :
 * - `sent` : email envoyé, ligne `OutboundMessage` `FALLBACK_EMAIL` `SENT` écrite ;
 * - les autres valeurs : rien n'est envoyé, et c'est normal (testeur supprimé, revenu sur Discord ou
 *   désinscrit entre-temps, sans email, campagne finie, email déjà parti pour cet incident).
 */
export type SendFallbackEmailOutcome =
  "sent" | "unknownTester" | "notContactable" | "noEmail" | "campaignOver" | "alreadySent";

/**
 * Tâche `fallback-email` (#30) : prévient par email un testeur à qui Discord refuse les messages
 * privés. Placée par `deliverDm` quand le testeur passe `UNREACHABLE` et qu'on a son email.
 *
 * L'email contient le lien signé vers son micro-test (`core.fallbackEmailAssignment`) : celui en
 * cours, ou celui que le bot n'a pas pu envoyer, qui passe alors `SENT` (remis par email).
 *
 * Elle peut être rejouée sans doublon : elle relit le testeur et son journal, et n'envoie rien si un
 * email est déjà parti pour cet incident (`core.fallbackEmailSent`). La clé d'idempotence
 * `fallback-email/<jobId>` couvre le cas d'un envoi réussi suivi d'une erreur avant l'écriture du
 * journal : Resend ne renvoie pas l'email au nouvel essai.
 * Refus du service d'email (adresse invalide…) : ligne `FAILED` et échec définitif. Erreur
 * passagère : ligne `FAILED`, puis pg-boss réessaie.
 */
export async function sendFallbackEmail(
  { prisma, email, webUrl, testerLinkSecret }: SendFallbackEmailDeps,
  testerId: string,
  { jobId, now = new Date() }: { jobId: string; now?: Date },
): Promise<SendFallbackEmailOutcome> {
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    select: {
      id: true,
      displayName: true,
      email: true,
      status: true,
      consentAt: true,
      campaign: {
        select: { name: true, status: true, deadline: true, owner: { select: { name: true } } },
      },
    },
  });
  if (!tester) return "unknownTester";
  if (!mayContact(tester.status, "FALLBACK_EMAIL")) return "notContactable";
  if (!tester.email) return "noEmail";
  const { campaign } = tester;
  if (campaignOver(campaign, now)) return "campaignOver";

  const [lastEmail, lastDm] = await Promise.all([
    prisma.outboundMessage.findFirst({
      where: { testerId, kind: "FALLBACK_EMAIL", status: "SENT" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    prisma.outboundMessage.findFirst({
      where: { testerId, kind: { not: "FALLBACK_EMAIL" }, status: "SENT" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);
  const history = {
    lastEmailAt: lastEmail?.createdAt ?? null,
    lastDmSentAt: lastDm?.createdAt ?? null,
  };
  if (fallbackEmailSent(history)) return "alreadySent";

  const assignments = await prisma.assignment.findMany({
    where: { testerId, status: { in: [...OPEN_ASSIGNMENT_STATUSES, "SCHEDULED"] } },
    orderBy: [{ microTest: { position: "asc" } }, { scheduledAt: "asc" }],
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      microTest: {
        select: {
          title: true,
          archivedAt: true,
          _count: { select: { questions: { where: { archivedAt: null } } } },
        },
      },
    },
  });
  const candidates = assignments
    // Un micro-test planifié sans question ne partirait pas non plus sur Discord.
    .filter((a) => a.status !== "SCHEDULED" || a.microTest._count.questions > 0)
    .map((a) => ({
      ...a,
      tester: { status: tester.status, consentAt: tester.consentAt },
      campaign: { status: campaign.status, deadline: campaign.deadline },
    }));
  const target = fallbackEmailAssignment(candidates, now);
  const assignment = target && candidates.find((c) => c.id === target.assignmentId);
  const link = assignment
    ? await testerWebLink({ webUrl, testerLinkSecret }, testerId, assignment.id, now)
    : null;
  // Sans lien (site pas configuré), le micro-test n'est ni cité ni marqué envoyé.
  const linked =
    target && assignment && link
      ? { kind: target.kind, id: assignment.id, title: assignment.microTest.title, link }
      : null;

  const message = buildFallbackEmail({
    testerName: tester.displayName,
    campaignName: campaign.name,
    ownerName: campaign.owner.name,
    microTest: linked && { title: linked.title, link: linked.link },
    webUrl,
  });

  try {
    await email.send({
      to: tester.email,
      ...message,
      idempotencyKey: `fallback-email/${jobId}`,
    });
  } catch (error) {
    await prisma.outboundMessage.create({
      data: { testerId, kind: "FALLBACK_EMAIL", status: "FAILED", error: errorText(error) },
    });
    if (error instanceof EmailRejectedError) {
      throw new PermanentJobError(error.message, { cause: error });
    }
    throw error;
  }

  await prisma.$transaction([
    ...(linked?.kind === "due"
      ? [
          prisma.assignment.updateMany({
            where: { id: linked.id, status: "SCHEDULED" },
            data: { status: "SENT", sentAt: now, currentQuestionIdx: 0 },
          }),
        ]
      : []),
    prisma.outboundMessage.create({
      data: { testerId, kind: "FALLBACK_EMAIL", status: "SENT" },
    }),
  ]);
  return "sent";
}
