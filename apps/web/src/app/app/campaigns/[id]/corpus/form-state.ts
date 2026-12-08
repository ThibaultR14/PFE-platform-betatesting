import type { MicroTestField, MicroTestFieldErrors } from "@microbeta/core";

/** Réponse de l'action d'ajout ou de modification d'un micro-test (un ajout redirige). */
export type MicroTestFormState =
  | null
  | { status: "saved"; at: number }
  | { status: "invalid"; errors: MicroTestFieldErrors; values: Record<MicroTestField, string> }
  | { status: "notFound" };
