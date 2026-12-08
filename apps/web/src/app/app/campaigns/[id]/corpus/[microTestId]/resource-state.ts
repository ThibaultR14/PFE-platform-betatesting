import type { ResourceError } from "@microbeta/core";

/** Réponse des actions d'ajout d'un document (lien ou fichier). */
export type ResourceFormState =
  | null
  | { status: "added"; at: number }
  | { status: "invalid"; error: ResourceError; values: { label: string; url: string } }
  | { status: "notFound" };
