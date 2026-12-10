import type { OutboundKind, Prisma, PrismaClient } from "@microbeta/db";
import { PermanentJobError } from "@microbeta/jobs";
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

/**
 * - `sent` : envoyé, ligne `SENT` écrite ;
 * - `unreachable` : messages privés fermés, ligne `FAILED`, testeur `ACTIVE` passé `UNREACHABLE` ;
 * - `failed` : autre échec, ligne `FAILED` (seulement avec `retry: false`).
 */
export type DeliveryOutcome = "sent" | "unreachable" | "failed";

/**
 * Envoie un message privé à un testeur et le journalise dans `OutboundMessage`, qu'il parte ou non.
 * Tous les messages privés du bot passent par ici.
 *
 * En cas d'échec :
 * - messages privés fermés (`DmUnavailableError`) : le testeur `ACTIVE` passe `UNREACHABLE`, sinon le
 *   scheduler réessaierait chaque minute. Sans effet sur un autre statut (`INVITED` pour l'accueil,
 *   `PAUSED` qui finit son micro-test) ;
 * - refus de Discord (`DmRejectedError`, 4xx) : `PermanentJobError`, un nouvel essai donnerait le
 *   même refus ;
 * - erreur passagère (429, 5xx, réseau) : relancée telle quelle, pg-boss réessaie avec un délai
 *   croissant.
 */
export async function deliverDm(
  { prisma, dm }: { prisma: PrismaClient; dm: DmSender },
  recipient: DmRecipient,
  kind: DmKind,
  message: DmMessage,
  { onSent, retry = true }: DeliverOptions = {},
): Promise<DeliveryOutcome> {
  const { testerId, discordUserId } = recipient;
  try {
    await dm.send(discordUserId, message);
  } catch (error) {
    const failed = prisma.outboundMessage.create({
      data: { testerId, kind, status: "FAILED", error: errorText(error) },
    });
    if (error instanceof DmUnavailableError) {
      await prisma.$transaction([
        failed,
        prisma.tester.updateMany({
          where: { id: testerId, status: "ACTIVE" },
          data: { status: "UNREACHABLE" },
        }),
      ]);
      return "unreachable";
    }
    await failed;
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
