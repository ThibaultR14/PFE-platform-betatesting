import type { CampaignField, CampaignFieldErrors } from "@microbeta/core";

/** Réponse de l'action de création quand la saisie est refusée (sinon : redirection). */
export interface CampaignFormState {
  errors: CampaignFieldErrors;
  /** Les valeurs saisies, pour ne rien perdre au nouvel affichage. */
  values: Record<CampaignField, string>;
}
