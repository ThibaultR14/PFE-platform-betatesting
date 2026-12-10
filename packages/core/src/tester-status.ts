import type { TesterState } from "./progress";

/*
 * Statut d'un testeur : ce qu'il peut changer lui-même depuis Discord (pause, reprise, stop), et
 * ce que le bot a le droit de lui envoyer selon son statut.
 *
 *   ACTIVE ──pause──▶ PAUSED ──resume──▶ ACTIVE
 *   INACTIVE ──resume──▶ ACTIVE (après deux relances sans réponse, #26)
 *   UNREACHABLE ──resume──▶ ACTIVE (messages privés rouverts, #30)
 *   tout statut sauf OPTED_OUT ──stop──▶ OPTED_OUT (définitif)
 */

export const TESTER_ACTIONS = ["pause", "resume", "stop"] as const;
export type TesterAction = (typeof TESTER_ACTIONS)[number];

export interface TesterTransition {
  /** Statuts depuis lesquels l'action est permise. */
  from: readonly TesterState[];
  to: TesterState;
}

/**
 * Un testeur INACTIVE (silencieux après deux relances, #26) peut reprendre lui-même. Un testeur
 * UNREACHABLE aussi (#30) : l'email de secours lui dit de rouvrir ses messages privés puis de
 * reprendre. Si Discord refuse encore, le prochain envoi le repasse UNREACHABLE.
 */
const TRANSITIONS: Record<TesterAction, TesterTransition> = {
  pause: { from: ["ACTIVE"], to: "PAUSED" },
  resume: { from: ["PAUSED", "INACTIVE", "UNREACHABLE"], to: "ACTIVE" },
  stop: { from: ["INVITED", "ACTIVE", "PAUSED", "INACTIVE", "UNREACHABLE"], to: "OPTED_OUT" },
};

export function isTesterAction(value: unknown): value is TesterAction {
  return typeof value === "string" && (TESTER_ACTIONS as readonly string[]).includes(value);
}

/** Transition d'une action, pour une mise à jour conditionnelle (`status IN from`). */
export function testerTransition(action: TesterAction): TesterTransition {
  return TRANSITIONS[action];
}

/**
 * Ce que donne `action` pour un testeur dans le statut `from` :
 * - `change` : le statut passe à `to` ;
 * - `unchanged` : le testeur est déjà dans le statut visé (double clic, ancien panneau…) ;
 * - `notAllowed` : l'action n'a pas de sens dans ce statut (pause d'un testeur inactif…).
 */
export type TesterActionOutcome =
  { kind: "change"; to: TesterState } | { kind: "unchanged" } | { kind: "notAllowed" };

export function testerActionOutcome(from: TesterState, action: TesterAction): TesterActionOutcome {
  const transition = TRANSITIONS[action];
  if (from === transition.to) return { kind: "unchanged" };
  if (transition.from.includes(from)) return { kind: "change", to: transition.to };
  return { kind: "notAllowed" };
}

/** Types de messages envoyés aux testeurs (`OutboundMessage.kind`). */
export const CONTACT_KINDS = [
  "WELCOME",
  "MICROTEST",
  "REMINDER",
  "REPLY",
  "FALLBACK_EMAIL",
] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

/**
 * Statuts à qui chaque type de message peut partir. Un désinscrit (`OPTED_OUT`) n'apparaît nulle
 * part : après `/stop`, plus rien ne lui est envoyé.
 */
const CONTACTABLE: Record<ContactKind, readonly TesterState[]> = {
  // Avant l'accord seulement : l'accueil porte le bouton « J'accepte ».
  WELCOME: ["INVITED"],
  // Accord donné, ni en pause, ni inactif, ni injoignable.
  MICROTEST: ["ACTIVE"],
  REMINDER: ["ACTIVE"],
  // Le testeur a posé une question : il attend la réponse, même en pause ou inactif.
  REPLY: ["ACTIVE", "PAUSED", "INACTIVE", "UNREACHABLE"],
  // Seulement quand Discord refuse les messages privés.
  FALLBACK_EMAIL: ["UNREACHABLE"],
};

/**
 * Règle commune de tous les envois : vrai si un message de ce type peut partir à un testeur dans
 * ce statut. Chaque tâche qui écrit à un testeur la vérifie au moment d'envoyer.
 */
export function mayContact(status: string, kind: ContactKind): boolean {
  return (CONTACTABLE[kind] as readonly string[]).includes(status);
}
