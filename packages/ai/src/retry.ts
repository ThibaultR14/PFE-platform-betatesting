import type { z } from "zod";
import { AiUnavailableError, type AiCallUsage, type AiProvider, type AiResult } from "./provider";

/** Pourquoi l'opération IA a échoué ; le site traduit le code pour le porteur. */
export type AiGenerationErrorCode = "invalidOutput" | "refused" | "unavailable";

export class AiGenerationError extends Error {
  readonly code: AiGenerationErrorCode;
  constructor(code: AiGenerationErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "AiGenerationError";
    this.code = code;
  }
}

/** Nombre d'appels au plus : le premier, plus une seule nouvelle tentative. */
export const GENERATION_ATTEMPTS = 2;

export type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };

/**
 * Appelle le modèle et valide sa réponse. Une réponse invalide (schéma ou règles métier), coupée
 * ou refusée donne une seule nouvelle tentative, avec les erreurs à corriger dans la demande.
 * Chaque appel facturé est passé à `onUsage` (y compris les tentatives ratées), pour `AiUsage`.
 *
 * Lève `AiGenerationError` après deux échecs, ou si le fournisseur ne répond pas.
 */
export async function generateWithRetry<Raw, Out>({
  provider,
  model,
  system,
  prompt,
  schema,
  validate,
  onUsage,
  maxTokens,
  label,
}: {
  provider: AiProvider;
  model: string;
  system: string;
  /** La demande, avec les erreurs de la tentative précédente (liste vide au premier appel). */
  prompt: (previousErrors: readonly string[]) => string;
  schema: z.ZodType<Raw>;
  /** Règles métier ; les erreurs, en français, sont renvoyées au modèle. */
  validate: (raw: Raw) => Validation<Out>;
  onUsage: (usage: AiCallUsage) => Promise<void> | void;
  maxTokens: number;
  /** Pour le message d'erreur (« Génération du corpus »…). */
  label: string;
}): Promise<Out> {
  let feedback: string[] = [];
  let last: Exclude<AiResult<Raw>["status"], "ok"> = "invalid";

  for (let attempt = 1; attempt <= GENERATION_ATTEMPTS; attempt++) {
    let result: AiResult<Raw>;
    try {
      result = await provider.generate({
        model,
        system,
        prompt: prompt(feedback),
        schema,
        maxTokens,
      });
    } catch (error) {
      if (error instanceof AiUnavailableError) {
        throw new AiGenerationError("unavailable", error.message, { cause: error });
      }
      throw error;
    }
    await onUsage(result.usage);

    if (result.status === "ok") {
      const validation = validate(result.output);
      if (validation.ok) return validation.value;
      last = "invalid";
      feedback = validation.errors;
    } else {
      last = result.status;
      feedback =
        result.status === "truncated"
          ? ["La réponse était trop longue et a été coupée : fais plus court."]
          : result.status === "invalid"
            ? ["La réponse n'était pas un JSON conforme au format demandé."]
            : [];
    }
  }

  throw new AiGenerationError(
    last === "refused" ? "refused" : "invalidOutput",
    `${label} impossible après ${GENERATION_ATTEMPTS} essais : ${last}. ${feedback.join(" ")}`.trim(),
  );
}
