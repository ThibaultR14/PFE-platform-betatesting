import { customId } from "../buttons/custom-id";

/** Bouton « Participer » sous l'annonce d'une campagne : `participate:<campaignId>`. */
export const PARTICIPATE_PREFIX = "participate";
/** Menu de `/annonce-campagne` quand le porteur a plusieurs campagnes : valeurs = ids de campagnes. */
export const ANNOUNCE_PICK_PREFIX = "announce";

export const participateButtonId = (campaignId: string): string =>
  customId(PARTICIPATE_PREFIX, campaignId);
