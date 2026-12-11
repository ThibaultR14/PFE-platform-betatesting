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
/** ⏭️ : envoie tout de suite le micro-test suivant (message de fin d'un micro-test, #105). */
export const NEXT_PREFIX = "next";
/** ❓ : ouvre la fenêtre de saisie d'une question au porteur. */
export const ASK_PREFIX = "ask";
/** Fenêtre de question envoyée, qu'elle vienne de ❓, du menu ou de `/question`. */
export const ASK_MODAL_PREFIX = "askm";
/** Identifiant du champ de la fenêtre de question. */
export const QUESTION_INPUT_ID = "question";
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
export const askButtonId = (testerId: string): string => customId(ASK_PREFIX, testerId);
export const nextButtonId = (testerId: string): string => customId(NEXT_PREFIX, testerId);
export const askModalId = (testerId: string): string => customId(ASK_MODAL_PREFIX, testerId);

/**
 * Ce qu'on fait de la campagne choisie dans le menu : afficher son panneau, poser une question au
 * porteur, recevoir le micro-test suivant (`/suivant`), ou une action sur le statut.
 */
export type PickAction = "panel" | "question" | "next" | TesterAction;

export const campaignPickId = (action: PickAction): string =>
  customId(CAMPAIGN_PICK_PREFIX, action);

/** Décode l'action du menu. `null` si elle est inconnue (ancien message…). */
export function parsePickAction(arg: string): PickAction | null {
  return arg === "panel" || arg === "question" || arg === "next" || isTesterAction(arg)
    ? arg
    : null;
}
