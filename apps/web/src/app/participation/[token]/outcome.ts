/** Ce qui vient de se passer, passé dans l'URL (`?etat=`) par la redirection d'une action. */
export const OUTCOME_PARAM = "etat";

export const PARTICIPATION_OUTCOMES = [
  "accepted",
  "paused",
  "resumed",
  "asked",
  "notAllowed",
  "nothingNext",
] as const;
export type ParticipationOutcome = (typeof PARTICIPATION_OUTCOMES)[number];

/** Les issues qui disent qu'il ne s'est rien passé. */
export const FAILED_OUTCOMES: ReadonlySet<ParticipationOutcome> = new Set([
  "notAllowed",
  "nothingNext",
]);

/**
 * L'issue à afficher. Une URL gardée ou rechargée plus tard peut contredire l'état du testeur
 * (« Vous êtes en pause » après une reprise) : dans ce cas, rien.
 */
export function outcomeToShow(value: unknown, testerStatus: string): ParticipationOutcome | null {
  const outcome = PARTICIPATION_OUTCOMES.find((o) => o === value) ?? null;
  if (outcome === "paused" && testerStatus !== "PAUSED") return null;
  if ((outcome === "accepted" || outcome === "resumed") && testerStatus !== "ACTIVE") return null;
  return outcome;
}
