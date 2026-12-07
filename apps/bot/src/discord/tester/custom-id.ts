import { isTesterAction, type TesterAction } from "@microbeta/core";
import { customId } from "../buttons/custom-id";

/**
 * `customId` des boutons de base d'une campagne (le « panneau ») : `<préfixe>:<testerId>`.
 * Ils portent le testeur, donc la campagne : un compte Discord peut participer à plusieurs.
 */
export const INFO_PREFIX = "info";
export const UNTIL_PREFIX = "until";
export const WHERE_PREFIX = "where";
export const PAUSE_PREFIX = "pause";
export const RESUME_PREFIX = "resume";
/** 🛑 : demande une confirmation. */
export const STOP_PREFIX = "stop";
/** « Oui, quitter la campagne » : désinscrit. */
export const STOP_CONFIRM_PREFIX = "stopok";
/** Menu de choix de la campagne : `campaign:<action>`, les valeurs sont des ids de testeurs. */
export const CAMPAIGN_PICK_PREFIX = "campaign";

export const infoButtonId = (testerId: string): string => customId(INFO_PREFIX, testerId);
export const untilButtonId = (testerId: string): string => customId(UNTIL_PREFIX, testerId);
export const whereButtonId = (testerId: string): string => customId(WHERE_PREFIX, testerId);
export const pauseButtonId = (testerId: string): string => customId(PAUSE_PREFIX, testerId);
export const resumeButtonId = (testerId: string): string => customId(RESUME_PREFIX, testerId);
export const stopButtonId = (testerId: string): string => customId(STOP_PREFIX, testerId);
export const stopConfirmButtonId = (testerId: string): string =>
  customId(STOP_CONFIRM_PREFIX, testerId);

/** Ce qu'on fait de la campagne choisie dans le menu : afficher son panneau, ou une action. */
export type PickAction = "panel" | TesterAction;

export const campaignPickId = (action: PickAction): string =>
  customId(CAMPAIGN_PICK_PREFIX, action);

/** Décode l'action du menu. `null` si elle est inconnue (ancien message…). */
export function parsePickAction(arg: string): PickAction | null {
  return arg === "panel" || isTesterAction(arg) ? arg : null;
}
