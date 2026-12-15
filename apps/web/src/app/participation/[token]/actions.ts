"use server";

import { isTesterAction, participationPath, type TesterQuestionError } from "@microbeta/core";
import { redirect } from "next/navigation";
import {
  acceptParticipation,
  askFromParticipation,
  changeParticipation,
  startNextMicroTest,
} from "@/server/participation";
import { testerLinkSecret } from "@/server/tester-page";
import { OUTCOME_PARAM, type ParticipationOutcome } from "./outcome";

/*
 * Boutons de la page « Ma participation ». Le jeton vient de l'URL, donc du navigateur : chaque
 * action le revérifie (`server/participation.ts`). Toutes finissent par une redirection, pour que
 * recharger la page ne rejoue rien.
 */

/** La page, avec ce qui vient de se passer. Sans issue : la page dit d'elle-même où on en est. */
function pagePath(token: string, outcome?: ParticipationOutcome): string {
  const path = participationPath(token);
  return outcome ? `${path}?${OUTCOME_PARAM}=${outcome}` : path;
}

const DONE = { pause: "paused", resume: "resumed", stop: undefined } as const;

export async function acceptAction(token: string): Promise<void> {
  const result = await acceptParticipation(token, testerLinkSecret());
  redirect(pagePath(token, result.status === "accepted" ? "accepted" : undefined));
}

/** Pause, reprise ou arrêt (« Je refuse » est un arrêt avant l'accord). */
export async function changeAction(token: string, action: unknown): Promise<void> {
  if (!isTesterAction(action)) redirect(pagePath(token));
  const result = await changeParticipation(token, testerLinkSecret(), action);
  if (result.status === "notAllowed") redirect(pagePath(token, "notAllowed"));
  redirect(pagePath(token, result.status === "done" ? DONE[action] : undefined));
}

export async function startNextAction(token: string): Promise<void> {
  const result = await startNextMicroTest(token, testerLinkSecret());
  if (result.status === "open") redirect(result.path);
  redirect(pagePath(token, result.status === "unavailable" ? "nothingNext" : undefined));
}

/** Question vide ou trop longue : l'erreur s'affiche sous le champ, le texte est gardé. */
export type QuestionFormState = null | { error: TesterQuestionError; value: string };

export async function askAction(
  token: string,
  _previous: QuestionFormState,
  formData: FormData,
): Promise<QuestionFormState> {
  const body = formData.get("question");
  const result = await askFromParticipation(token, testerLinkSecret(), body);
  if (result.status === "error") {
    return { error: result.error, value: typeof body === "string" ? body : "" };
  }
  redirect(pagePath(token, result.status === "invalid" ? undefined : result.status));
}
