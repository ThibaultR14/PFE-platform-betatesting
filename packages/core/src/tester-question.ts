import { mayContact } from "./tester-status";

/** Question d'un testeur au porteur, posée depuis Discord (bouton ❓ ou `/question`). */

/** Limite de la fenêtre de saisie ; le message de réponse n'en rappelle que le début. */
export const TESTER_QUESTION_MAX = 1_000;

export type TesterQuestionError = "required" | "tooLong";

export type ParsedTesterQuestion =
  { ok: true; value: string } | { ok: false; error: TesterQuestionError };

export function parseTesterQuestion(raw: unknown): ParsedTesterQuestion {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text === "") return { ok: false, error: "required" };
  if (text.length > TESTER_QUESTION_MAX) return { ok: false, error: "tooLong" };
  return { ok: true, value: text };
}

/**
 * Vrai si un testeur dans ce statut peut poser une question au porteur. On n'accepte une question
 * que si la réponse pourra lui être renvoyée : mêmes statuts que `mayContact(status, "REPLY")`.
 * Un désinscrit ou un testeur qui n'a pas encore donné son accord ne peut pas en poser.
 */
export function mayAskOwner(status: string): boolean {
  return mayContact(status, "REPLY");
}
