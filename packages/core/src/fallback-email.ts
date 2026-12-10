import { OPEN_ASSIGNMENT_STATUSES } from "./reminders";
import { SENDABLE_TESTER_STATUS, beforeDeadline, isDue, type DueCandidate } from "./scheduling";

/*
 * Email de secours (#30) : quand Discord refuse les messages privés, le testeur passe UNREACHABLE
 * et, si on a son adresse, reçoit un email avec le lien vers son micro-test sur le web.
 */

/** Ce qu'il faut savoir du journal d'envois (`OutboundMessage`) d'un testeur. */
export interface FallbackEmailHistory {
  /** Dernier email de secours parti (`FALLBACK_EMAIL`, `SENT`), ou `null`. */
  lastEmailAt: Date | null;
  /** Dernier message privé Discord parti (tout autre type, `SENT`), ou `null`. */
  lastDmSentAt: Date | null;
}

/**
 * Vrai si l'email de secours est déjà parti pour cet incident : un email est parti après le dernier
 * message privé réussi. Un testeur qui reprend avec ses messages privés toujours fermés repasse
 * injoignable sans recevoir un second email. S'il revient vraiment sur Discord (un message passe),
 * un nouvel incident donnera un nouvel email.
 */
export function fallbackEmailSent({ lastEmailAt, lastDmSentAt }: FallbackEmailHistory): boolean {
  if (lastEmailAt === null) return false;
  return lastDmSentAt === null || lastDmSentAt.getTime() <= lastEmailAt.getTime();
}

/** Un assignment du testeur, avec ce qu'il faut pour choisir celui du lien. */
export interface FallbackCandidate extends DueCandidate {
  id: string;
}

/**
 * Le micro-test vers lequel pointe l'email :
 * - `open` : un micro-test envoyé pas fini (non archivé) ;
 * - `due` : un micro-test planifié arrivé à échéance, que le bot n'a pas pu envoyer. Même règle que
 *   `isDue`, sauf le statut du testeur (injoignable). Il passe `SENT` avec l'email : il a été remis
 *   par email, et la page web n'accepte que les micro-tests envoyés ;
 * - `null` : rien à faire maintenant, l'email explique seulement comment revenir sur Discord.
 */
export type FallbackAssignment = { kind: "open" | "due"; assignmentId: string } | null;

export function fallbackEmailAssignment(
  candidates: readonly FallbackCandidate[],
  now: Date,
): FallbackAssignment {
  const open = candidates.find(
    (c) =>
      (OPEN_ASSIGNMENT_STATUSES as readonly string[]).includes(c.status) &&
      c.microTest.archivedAt === null,
  );
  if (open) return { kind: "open", assignmentId: open.id };

  const due = candidates.find((c) =>
    isDue({ ...c, tester: { ...c.tester, status: SENDABLE_TESTER_STATUS } }, now),
  );
  return due ? { kind: "due", assignmentId: due.id } : null;
}

/**
 * Vrai si la campagne est finie (terminée ou date limite passée) : l'email inviterait à reprendre
 * une campagne qui n'envoie plus rien.
 */
export function campaignOver(
  campaign: { status: string; deadline: Date | null },
  now: Date,
): boolean {
  return campaign.status === "DONE" || !beforeDeadline(campaign.deadline, now);
}
