import type { z } from "zod";

/**
 * Couche d'abstraction : le reste du code ne connaît que cette interface. Changer de fournisseur
 * d'IA = écrire une autre implémentation (docs/decisions.md, 2026-11-24).
 */

/** Ce qu'un appel a consommé, pour `AiUsage`. */
export interface AiCallUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface AiRequest<T> {
  model: string;
  /** Instructions générales (rôle, règles). */
  system: string;
  /** Demande de ce tour (données du porteur, erreurs à corriger…). */
  prompt: string;
  /** Forme attendue de la réponse (sortie JSON structurée). */
  schema: z.ZodType<T>;
  maxTokens: number;
}

/**
 * Résultat d'un appel. Hors `unavailable`, l'appel a été facturé : `usage` est toujours là.
 * - `invalid` : JSON illisible ou hors schéma ;
 * - `truncated` : réponse coupée (`max_tokens`) ;
 * - `refused` : le modèle a refusé (classifieurs de sécurité).
 */
export type AiResult<T> =
  | { status: "ok"; output: T; usage: AiCallUsage }
  | { status: "invalid" | "truncated" | "refused"; detail: string; usage: AiCallUsage };

export interface AiProvider {
  /** Lève `AiUnavailableError` si le service ne répond pas (réseau, clé, quota du fournisseur). */
  generate<T>(request: AiRequest<T>): Promise<AiResult<T>>;
}

/** Le fournisseur ne répond pas : rien n'a été facturé. */
export class AiUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AiUnavailableError";
  }
}
