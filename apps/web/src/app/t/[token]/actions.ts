"use server";

import type { AnswerError } from "@microbeta/core";
import { submitWebAnswers, testerLinkSecret, type WebSubmission } from "@/server/tester-page";

export type WebAnswersState =
  | null
  | { status: "completed"; nextAt: string | null }
  | { status: "errors"; errors: Record<string, AnswerError> }
  | { status: "stale" | "invalid" | "optedOut" | "notSent" | "alreadyCompleted" };

/**
 * Envoi du formulaire. Champs : `v:<questionId>` (version affichée) et `q:<questionId>` (valeurs).
 * Le jeton est revérifié ici : il vient de l'URL, donc du navigateur.
 */
export async function submitWebAnswersAction(
  token: string,
  _previous: WebAnswersState,
  formData: FormData,
): Promise<WebAnswersState> {
  const submission = new Map<string, { version: number; values: string[] }>();
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith("v:") || typeof value !== "string") continue;
    const id = key.slice(2);
    submission.set(id, {
      version: Number(value),
      values: formData.getAll(`q:${id}`).filter((v): v is string => typeof v === "string"),
    });
  }
  const result = await submitWebAnswers(token, testerLinkSecret(), submission as WebSubmission);
  if (result.status === "completed") {
    return { status: "completed", nextAt: result.nextAt?.toISOString() ?? null };
  }
  return result;
}
