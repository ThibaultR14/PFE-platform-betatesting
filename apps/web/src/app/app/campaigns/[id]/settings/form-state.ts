import type { RhythmField, RhythmFieldErrors } from "@microbeta/core";

/** Réponse de l'action « Enregistrer » du rythme. */
export type RhythmFormState =
  | null
  | { status: "saved"; at: number }
  | { status: "notFound" | "notEditable" }
  | { status: "invalid"; errors: RhythmFieldErrors; values: Record<RhythmField, string> };
