/**
 * Email facultatif d'un testeur (#96), demandé sur la page d'accord du lien d'invitation. Il sert
 * seulement à l'email de secours (#30), quand le bot ne peut plus écrire au testeur sur Discord.
 */

/** Longueur maximale d'une adresse (RFC 5321). */
export const TESTER_EMAIL_MAX = 254;

export type TesterEmailError = "invalid" | "tooLong";

/** `value: null` : pas d'email, le champ est facultatif. */
export type ParsedTesterEmail =
  { ok: true; value: string | null } | { ok: false; error: TesterEmailError };

// Volontairement simple : une partie locale, un `@`, un domaine avec au moins un point, sans espace
// ni second `@`. Le fournisseur d'email refuse le reste au moment de l'envoi.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export function parseTesterEmail(raw: unknown): ParsedTesterEmail {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text === "") return { ok: true, value: null };
  if (text.length > TESTER_EMAIL_MAX) return { ok: false, error: "tooLong" };
  // Caractères de contrôle (retour à la ligne…) : refusés, l'adresse finit dans un en-tête d'email.
  if (!EMAIL_SHAPE.test(text) || /\p{Cc}/u.test(text)) return { ok: false, error: "invalid" };
  return { ok: true, value: text };
}
