import type { MicroTestField, MicroTestFieldErrors } from "@microbeta/core";

/** Réponse de l'action d'ajout ou de modification d'un micro-test. */
export type MicroTestFormState =
  | null
  | {
      status: "saved";
      at: number;
      /** Id du micro-test ajouté (null pour une modification). */ addedId: string | null;
    }
  | { status: "invalid"; errors: MicroTestFieldErrors; values: Record<MicroTestField, string> }
  | { status: "notFound" };
