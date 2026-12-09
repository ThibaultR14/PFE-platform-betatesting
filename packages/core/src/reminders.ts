import type { TesterState } from "./progress";
import { SENDABLE_CAMPAIGN_STATUS, beforeDeadline } from "./scheduling";
import { mayContact } from "./tester-status";
import { addHours } from "./time";

/*
 * Relances d'un micro-test envoyé et resté sans réponse (#26).
 *
 * Avec les délais par défaut (relance 1 à 24 h, relance 2 à 72 h), un testeur silencieux reçoit la
 * relance 1 à J+1, la relance 2 à J+3, puis passe INACTIVE à J+5 : après la relance 2, il a encore
 * l'écart entre les deux relances (`reminderGap`) pour répondre.
 *
 * Chaque étape attend aussi :
 * - `reminderGap` après l'étape précédente : après une pause ou une panne du bot, les relances
 *   restent espacées au lieu de partir à une minute d'intervalle, et une relance manuelle décale
 *   la suite ;
 * - un silence depuis la dernière réponse au micro-test : un testeur en train de répondre n'est pas
 *   relancé, et un testeur inactif qui recommence à répondre n'est pas remis inactif aussitôt.
 *
 * Une reprise (« Reprendre » après une pause ou une inactivité) remet le compteur à zéro : le cycle
 * repart, et la relance 1 repose la question en cours dès que son délai est passé.
 */

/** Statuts d'un assignment envoyé qui attend encore des réponses : lui seul peut être relancé. */
export const OPEN_ASSIGNMENT_STATUSES = ["SENT", "IN_PROGRESS"] as const;

/**
 * Seul statut de testeur qui reçoit des relances, pour filtrer en SQL. Même règle que
 * `mayContact(status, "REMINDER")`.
 */
export const REMINDABLE_TESTER_STATUS = "ACTIVE";

/** Nombre de relances par micro-test. Au-delà, le testeur passe INACTIVE. */
export const MAX_REMINDERS = 2;

export type ReminderNumber = 1 | 2;

/** Ce qu'il faut faire maintenant pour un assignment : rien, une relance, ou le passer inactif. */
export type ReminderAction = "none" | "reminder1" | "reminder2" | "markInactive";

/** Ce que les relances ont besoin de savoir d'un assignment. */
export interface ReminderAssignment {
  status: string;
  sentAt: Date | null;
  reminderCount: number;
  lastReminderAt: Date | null;
  /** Date de la dernière réponse à ce micro-test (Discord ou web), `null` s'il n'y en a pas. */
  lastAnswerAt: Date | null;
  tester: { status: string };
}

/** Ce que les relances ont besoin de savoir de la campagne. */
export interface ReminderCampaign {
  status: string;
  deadline: Date | null;
  reminder1Hours: number;
  reminder2Hours: number;
}

/** Vrai si l'assignment a été envoyé et attend encore des réponses. */
export function isOpenAssignment(status: string): boolean {
  return (OPEN_ASSIGNMENT_STATUSES as readonly string[]).includes(status);
}

/**
 * Écart entre les deux relances, attendu aussi avant le passage en inactif. Au moins une heure,
 * même si les réglages enregistrés étaient incohérents (relance 2 avant la relance 1).
 */
export function reminderGap(campaign: Pick<ReminderCampaign, "reminder1Hours" | "reminder2Hours">) {
  return Math.max(campaign.reminder2Hours - campaign.reminder1Hours, 1);
}

/** Étape suivante des relances d'un assignment, et la date à partir de laquelle elle est due. */
export interface ReminderStep {
  action: Exclude<ReminderAction, "none">;
  dueAt: Date;
}

/**
 * Étape suivante et son échéance, d'après les seules dates (sans regarder les statuts) : relance 1,
 * relance 2, puis passage en inactif. `null` si le micro-test n'a pas de date d'envoi.
 */
export function nextReminderStep(
  assignment: Pick<
    ReminderAssignment,
    "sentAt" | "reminderCount" | "lastReminderAt" | "lastAnswerAt"
  >,
  campaign: Pick<ReminderCampaign, "reminder1Hours" | "reminder2Hours">,
): ReminderStep | null {
  const { sentAt, reminderCount, lastReminderAt, lastAnswerAt } = assignment;
  if (sentAt === null) return null;

  const r1 = campaign.reminder1Hours;
  const r2 = campaign.reminder2Hours;
  const gap = reminderGap(campaign);
  const lastReminder = lastReminderAt ?? sentAt;

  if (reminderCount <= 0) {
    return {
      action: "reminder1",
      dueAt: latest(addHours(sentAt, r1), lastAnswerAt && addHours(lastAnswerAt, r1)),
    };
  }
  const afterPrevious = [addHours(lastReminder, gap), lastAnswerAt && addHours(lastAnswerAt, gap)];
  if (reminderCount === 1) {
    return { action: "reminder2", dueAt: latest(addHours(sentAt, r2), ...afterPrevious) };
  }
  return { action: "markInactive", dueAt: latest(addHours(sentAt, r2 + gap), ...afterPrevious) };
}

/**
 * Prochaine étape due pour cet assignment (tâche `scheduler-tick`) :
 * - `reminder1` / `reminder2` : la relance à envoyer ;
 * - `markInactive` : deux relances sont restées sans réponse, le testeur passe INACTIVE ;
 * - `none` : rien à faire maintenant. C'est toujours le cas si l'assignment n'est pas ouvert
 *   (`SENT` ou `IN_PROGRESS`), si le testeur ne peut pas être relancé (en pause, inactif,
 *   injoignable, désinscrit : `mayContact(status, "REMINDER")`), si la campagne n'est pas lancée
 *   (en pause, terminée) ou si sa date limite est passée.
 */
export function nextReminderAction(
  assignment: ReminderAssignment,
  campaign: ReminderCampaign,
  now: Date,
): ReminderAction {
  if (!mayRemind(assignment, campaign, now)) return "none";
  const step = nextReminderStep(assignment, campaign);
  return step && now.getTime() >= step.dueAt.getTime() ? step.action : "none";
}

/**
 * La relance qui peut partir maintenant, **sans tenir compte des délais** : pour le bouton
 * « Relancer maintenant » du porteur, et pour la tâche `reminder`, qui revérifie avant d'envoyer.
 * - `ok` : la relance n°`reminderNumber` (celle qui suit les relances déjà envoyées) ;
 * - `notOpen` : rien à relancer (micro-test pas encore envoyé, déjà terminé ou passé) ;
 * - `testerUnavailable` : le testeur ne peut pas être relancé (en pause, inactif, injoignable…) ;
 * - `campaignClosed` : campagne pas lancée, en pause, terminée, ou date limite passée ;
 * - `maxReached` : les deux relances sont déjà parties.
 */
export type NextReminder =
  | { ok: true; reminderNumber: ReminderNumber }
  | { ok: false; reason: "notOpen" | "testerUnavailable" | "campaignClosed" | "maxReached" };

export function nextReminder(
  assignment: Pick<ReminderAssignment, "status" | "sentAt" | "reminderCount" | "tester">,
  campaign: Pick<ReminderCampaign, "status" | "deadline">,
  now: Date,
): NextReminder {
  if (!isOpenAssignment(assignment.status) || assignment.sentAt === null) {
    return { ok: false, reason: "notOpen" };
  }
  if (!mayContact(assignment.tester.status, "REMINDER")) {
    return { ok: false, reason: "testerUnavailable" };
  }
  if (!campaignOpen(campaign, now)) return { ok: false, reason: "campaignClosed" };
  if (assignment.reminderCount >= MAX_REMINDERS) return { ok: false, reason: "maxReached" };
  return { ok: true, reminderNumber: assignment.reminderCount <= 0 ? 1 : 2 };
}

/**
 * Statut d'un testeur après une réponse à un micro-test : un testeur inactif qui répond (sur
 * Discord ou sur la page web) redevient actif, sinon le micro-test suivant ne partirait jamais.
 * Les autres statuts ne changent pas (un testeur en pause peut finir son micro-test et rester en
 * pause ; un injoignable relève de l'email de secours, #30).
 */
export function statusAfterAnswer(status: TesterState): TesterState {
  return status === "INACTIVE" ? "ACTIVE" : status;
}

function mayRemind(
  assignment: Pick<ReminderAssignment, "status" | "tester">,
  campaign: Pick<ReminderCampaign, "status" | "deadline">,
  now: Date,
): boolean {
  return (
    isOpenAssignment(assignment.status) &&
    mayContact(assignment.tester.status, "REMINDER") &&
    campaignOpen(campaign, now)
  );
}

function campaignOpen(campaign: Pick<ReminderCampaign, "status" | "deadline">, now: Date) {
  return campaign.status === SENDABLE_CAMPAIGN_STATUS && beforeDeadline(campaign.deadline, now);
}

/** La plus tardive des dates (les `null` sont ignorées ; la première est obligatoire). */
function latest(first: Date, ...others: (Date | null)[]): Date {
  return others.reduce<Date>(
    (max, date) => (date !== null && date.getTime() > max.getTime() ? date : max),
    first,
  );
}
