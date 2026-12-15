import type { OutboundKind, Prisma, PrismaClient } from "@microbeta/db";
import { PermanentJobError, enqueue, type JobSender } from "@microbeta/jobs";
import {
  DmRejectedError,
  DmUnavailableError,
  errorText,
  type DmMessage,
  type DmSender,
} from "./messaging";

/** Les types de messages qui partent en privé sur Discord (l'email de secours a sa tâche). */
export type DmKind = Exclude<OutboundKind, "FALLBACK_EMAIL">;

/** À qui écrire : le testeur (pour le journal et son statut) et son compte Discord. */
export interface DmRecipient {
  testerId: string;
  discordUserId: string;
}

/**
 * Le compte Discord d'un testeur, d'après sa ligne. La base le garantit pour le canal DISCORD ; un
 * testeur par email (#107) n'en a pas, et passe par `email/deliver.ts`.
 */
export function dmRecipient(tester: { id: string; discordUserId: string | null }): DmRecipient {
  if (!tester.discordUserId) throw new Error(`Testeur ${tester.id} sans compte Discord.`);
  return { testerId: tester.id, discordUserId: tester.discordUserId };
}

export interface DeliverOptions {
  /**
   * Écritures à faire avec la ligne `SENT`, dans la même transaction (par ex. l'assignment qui
   * passe `SENT`). Appelé seulement si l'envoi a réussi.
   */
  onSent?: () => Prisma.PrismaPromise<unknown>[];
  /**
   * `true` (par défaut) : une erreur passagère est relancée, pour que pg-boss réessaie la tâche.
   * `false` : `"failed"` est renvoyé à la place (le message ne doit pas être renvoyé par la tâche :
   * ce sont les relances qui le reposeront).
   */
  retry?: boolean;
}

/** Ce dont `deliverDm` a besoin : la BDD, l'envoi des messages privés, et la file pg-boss. */
export interface DeliverDeps {
  prisma: PrismaClient;
  dm: DmSender;
  /** Pour placer `fallback-email` quand le testeur devient injoignable (#30). */
  jobs: JobSender;
}

/**
 * - `sent` : envoyé, ligne `SENT` écrite ;
 * - `unreachable` : messages privés fermés, ligne `FAILED`, testeur `ACTIVE` passé `UNREACHABLE` ;
 * - `failed` : autre échec, ligne `FAILED` (seulement avec `retry: false`).
 */
export type DeliveryOutcome = "sent" | "unreachable" | "failed";

/**
 * Envoie un message privé à un testeur et le journalise dans `OutboundMessage`, qu'il parte ou non.
 * Tous les messages privés du bot passent par ici (les emails : `email/deliver.ts`).
 *
 * En cas d'échec :
 * - messages privés fermés (`DmUnavailableError`) : le testeur `ACTIVE` passe `UNREACHABLE`, sinon le
 *   scheduler réessaierait chaque minute. Sans effet sur un autre statut (`INVITED` pour l'accueil,
 *   `PAUSED` qui finit son micro-test). Seul l'appel qui a fait ce passage place `fallback-email`, et
 *   seulement si on a l'email du testeur (#30). Si la tâche ne part pas, le testeur repasse `ACTIVE`
 *   et l'erreur est relancée : la tâche d'envoi sera réessayée et refera le passage ;
 * - refus de Discord (`DmRejectedError`, 4xx) : `PermanentJobError`, un nouvel essai donnerait le
 *   même refus ;
 * - erreur passagère (429, 5xx, réseau) : relancée telle quelle, pg-boss réessaie avec un délai
 *   croissant.
 */
export async function deliverDm(
  { prisma, dm, jobs }: DeliverDeps,
  recipient: DmRecipient,
  kind: DmKind,
  message: DmMessage,
  { onSent, retry = true }: DeliverOptions = {},
): Promise<DeliveryOutcome> {
  const { testerId, discordUserId } = recipient;
  try {
    await dm.send(discordUserId, message);
  } catch (error) {
    const failed = { testerId, kind, status: "FAILED" as const, error: errorText(error) };
    if (error instanceof DmUnavailableError) {
      await markUnreachable({ prisma, jobs }, testerId, failed);
      return "unreachable";
    }
    await prisma.outboundMessage.create({ data: failed });
    if (!retry) return "failed";
    if (error instanceof DmRejectedError) {
      throw new PermanentJobError(error.message, { cause: error });
    }
    throw error;
  }

  await prisma.$transaction([
    ...(onSent?.() ?? []),
    prisma.outboundMessage.create({ data: { testerId, kind, status: "SENT" } }),
  ]);
  return "sent";
}

/**
 * Journalise le refus et passe le testeur `ACTIVE` → `UNREACHABLE`, dans une transaction. Si c'est
 * cet appel qui a fait le passage et qu'on a l'email du testeur, place `fallback-email`. Deux refus
 * simultanés ne placent donc qu'une tâche, et un testeur déjà injoignable n'en reçoit pas d'autre.
 */
async function markUnreachable(
  { prisma, jobs }: Pick<DeliverDeps, "prisma" | "jobs">,
  testerId: string,
  failed: Prisma.OutboundMessageUncheckedCreateInput,
): Promise<void> {
  const needsEmail = await prisma.$transaction(async (tx) => {
    await tx.outboundMessage.create({ data: failed });
    const { count } = await tx.tester.updateMany({
      where: { id: testerId, status: "ACTIVE" },
      data: { status: "UNREACHABLE" },
    });
    if (count === 0) return false;
    const tester = await tx.tester.findUnique({ where: { id: testerId }, select: { email: true } });
    return Boolean(tester?.email);
  });
  if (!needsEmail) return;

  try {
    await enqueue(jobs, "fallback-email", { testerId });
  } catch (error) {
    // Sans la tâche, le testeur ne serait jamais prévenu : on annule le passage, et la tâche d'envoi
    // réessaiera (même schéma que `replyToQuestion` côté site).
    await prisma.tester.updateMany({
      where: { id: testerId, status: "UNREACHABLE" },
      data: { status: "ACTIVE" },
    });
    throw error;
  }
}
