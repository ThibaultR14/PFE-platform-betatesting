import type { QuestionFieldErrors } from "@microbeta/core";

/** Réponse de l'action d'ajout ou de modification d'une question. */
export type QuestionFormState =
  | null
  | { status: "saved"; at: number }
  | {
      status: "invalid";
      errors: QuestionFieldErrors;
      values: { type: string; prompt: string; options: string[]; required: boolean };
    }
  | { status: "typeLocked" }
  | { status: "notFound" };
