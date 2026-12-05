/**
 * Cycle de vie d'une campagne : brouillon, lancée, en pause, terminée.
 *
 *   DRAFT ──launch──▶ ACTIVE ◀──resume── PAUSED
 *                       │  └────pause────▶  │
 *                       └──finish──▶ DONE ◀─┘ finish
 *
 * DONE est définitif. Le bot n'envoie de micro-tests que pour une campagne ACTIVE (`isDue`).
 */

export const CAMPAIGN_STATUSES = ["DRAFT", "ACTIVE", "PAUSED", "DONE"] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_ACTIONS = ["launch", "pause", "resume", "finish"] as const;
export type CampaignAction = (typeof CAMPAIGN_ACTIONS)[number];

const TRANSITIONS: Record<CampaignAction, { from: readonly CampaignStatus[]; to: CampaignStatus }> =
  {
    launch: { from: ["DRAFT"], to: "ACTIVE" },
    pause: { from: ["ACTIVE"], to: "PAUSED" },
    resume: { from: ["PAUSED"], to: "ACTIVE" },
    finish: { from: ["ACTIVE", "PAUSED"], to: "DONE" },
  };

export function isCampaignAction(value: unknown): value is CampaignAction {
  return typeof value === "string" && (CAMPAIGN_ACTIONS as readonly string[]).includes(value);
}

/** Statut après `action`, ou `null` si l'action n'est pas permise depuis `from`. */
export function nextCampaignStatus(
  from: CampaignStatus,
  action: CampaignAction,
): CampaignStatus | null {
  const transition = TRANSITIONS[action];
  return transition.from.includes(from) ? transition.to : null;
}

/** Actions proposées au porteur pour une campagne dans ce statut, dans l'ordre d'affichage. */
export function availableCampaignActions(status: CampaignStatus): CampaignAction[] {
  return CAMPAIGN_ACTIONS.filter((action) => nextCampaignStatus(status, action) !== null);
}

/** Vrai tant que la campagne n'est pas terminée : rythme et corpus restent modifiables. */
export function isCampaignEditable(status: CampaignStatus): boolean {
  return status !== "DONE";
}

/** Ce que la vérification de lancement a besoin de savoir du corpus. */
export interface LaunchableMicroTest {
  title: string;
  archivedAt: Date | null;
  questions: readonly { prompt: string; archivedAt: Date | null }[];
}

export type LaunchError =
  | { code: "noMicroTests" }
  | { code: "emptyMicroTest"; title: string }
  | { code: "emptyQuestion"; title: string }
  | { code: "deadlinePassed" };

/**
 * Pourquoi la campagne ne peut pas être lancée (liste vide : elle peut l'être). Au moins un
 * micro-test actif, chacun avec au moins une question, aucune question vide, date limite à venir.
 */
export function launchErrors(
  campaign: { deadline: Date | null; microTests: readonly LaunchableMicroTest[] },
  now: Date,
): LaunchError[] {
  const errors: LaunchError[] = [];
  const active = campaign.microTests.filter((mt) => mt.archivedAt === null);
  if (active.length === 0) errors.push({ code: "noMicroTests" });
  for (const mt of active) {
    const questions = mt.questions.filter((q) => q.archivedAt === null);
    if (questions.length === 0) {
      errors.push({ code: "emptyMicroTest", title: mt.title });
    } else if (questions.some((q) => q.prompt.trim() === "")) {
      errors.push({ code: "emptyQuestion", title: mt.title });
    }
  }
  if (campaign.deadline !== null && campaign.deadline.getTime() <= now.getTime()) {
    errors.push({ code: "deadlinePassed" });
  }
  return errors;
}
