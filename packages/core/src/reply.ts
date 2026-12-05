/** Réponse du porteur à une question de testeur, renvoyée par le bot dans Discord. */

/** Un message Discord fait 2 000 caractères au plus ; le bot y ajoute la question et le contexte. */
export const REPLY_MAX = 1_500;

export type ReplyInputError = "required" | "tooLong";

export type ParsedReply = { ok: true; value: string } | { ok: false; error: ReplyInputError };

export function parseReplyInput(raw: unknown): ParsedReply {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text === "") return { ok: false, error: "required" };
  if (text.length > REPLY_MAX) return { ok: false, error: "tooLong" };
  return { ok: true, value: text };
}
