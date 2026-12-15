import type { OutboundKind, Prisma, PrismaClient } from "@microbeta/db";
import { PermanentJobError } from "@microbeta/jobs";
import { errorText } from "../messaging";
import { EmailRejectedError, type EmailContent, type EmailSender } from "./sender";

export interface DeliverEmailDeps {
  prisma: PrismaClient;
  email: EmailSender;
}

export interface DeliverEmailOptions {
  /**
   * Clé tirée de ce qui est envoyé (`microtest/<assignmentId>`…), pas de la tâche : si l'écriture
   * en base échoue après l'envoi, le nouvel essai ou la tâche replacée par le scheduler ne renvoie
   * pas l'email (le service garde la clé 24 h).
   */
  idempotencyKey: string;
  /** Écritures à faire avec la ligne `SENT`, dans la même transaction. */
  onSent?: () => Prisma.PrismaPromise<unknown>[];
}

/** À qui écrire, d'après la ligne du testeur. La base garantit l'adresse pour le canal EMAIL. */
export function emailRecipient(tester: { id: string; email: string | null }) {
  if (!tester.email) throw new Error(`Testeur ${tester.id} sans adresse email.`);
  return { testerId: tester.id, to: tester.email };
}

/**
 * Envoie un email à un testeur et le journalise dans `OutboundMessage`, qu'il parte ou non. C'est le
 * pendant de `deliverDm` (messages privés Discord).
 *
 * En cas d'échec, ligne `FAILED`, puis :
 * - refus du service (`EmailRejectedError` : adresse invalide, domaine pas vérifié…) :
 *   `PermanentJobError`, un nouvel essai donnerait le même refus. Le testeur ne change pas de
 *   statut : il a prouvé son adresse en confirmant, donc un refus vient de notre configuration ;
 * - erreur passagère : relancée, pg-boss réessaie.
 */
export async function deliverEmail(
  { prisma, email }: DeliverEmailDeps,
  { testerId, to }: { testerId: string; to: string },
  kind: OutboundKind,
  content: EmailContent,
  { idempotencyKey, onSent }: DeliverEmailOptions,
): Promise<void> {
  try {
    await email.send({ to, ...content, idempotencyKey });
  } catch (error) {
    await prisma.outboundMessage.create({
      data: { testerId, kind, status: "FAILED", error: errorText(error) },
    });
    if (error instanceof EmailRejectedError) {
      throw new PermanentJobError(error.message, { cause: error });
    }
    throw error;
  }

  await prisma.$transaction([
    ...(onSent?.() ?? []),
    prisma.outboundMessage.create({ data: { testerId, kind, status: "SENT" } }),
  ]);
}
