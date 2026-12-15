import { parseTesterEmail, type TesterEmailError } from "./tester-email";

/*
 * Inscription d'un testeur par email, sans Discord (#107) : un nom et une adresse, tapés sur la page
 * d'invitation. Le testeur n'a pas de compte : l'adresse l'identifie dans la campagne, et le clic
 * sur « J'accepte » de la page liée dans le mail de confirmation prouve qu'elle est à lui.
 */

/** Longueur maximale du nom affiché au porteur. */
export const TESTER_NAME_MAX = 50;

export type EmailSignupField = "name" | "email";
export type EmailSignupErrors = {
  name?: "required" | "tooLong";
  email?: "required" | TesterEmailError;
};

export interface EmailSignup {
  displayName: string;
  /** En minuscules : `Alice@…` et `alice@…` sont le même testeur. */
  email: string;
}

export type ParsedEmailSignup =
  { ok: true; value: EmailSignup } | { ok: false; errors: EmailSignupErrors };

export function parseEmailSignup(raw: { name: unknown; email: unknown }): ParsedEmailSignup {
  const errors: EmailSignupErrors = {};

  // Espaces et caractères de contrôle réduits à une espace : le nom tient sur une ligne.
  const displayName =
    typeof raw.name === "string" ? raw.name.replace(/[\s\p{Cc}]+/gu, " ").trim() : "";
  if (displayName === "") errors.name = "required";
  else if (displayName.length > TESTER_NAME_MAX) errors.name = "tooLong";

  const email = parseTesterEmail(raw.email);
  if (!email.ok) errors.email = email.error;
  else if (email.value === null) errors.email = "required";

  if (!email.ok || email.value === null || errors.name) return { ok: false, errors };
  return { ok: true, value: { displayName, email: email.value.toLowerCase() } };
}

/** Mails de confirmation envoyés au plus pour une inscription. */
export const CONFIRMATION_MAX = 3;
/** Temps à attendre entre deux mails de confirmation. */
export const CONFIRMATION_INTERVAL_MINUTES = 10;

/**
 * Vrai si un mail de confirmation peut partir, d'après ceux déjà partis. Un testeur qui n'a rien
 * reçu peut redemander le sien en se réinscrivant, mais la page d'invitation est publique : sans
 * limite, elle servirait à inonder l'adresse de quelqu'un d'autre.
 */
export function mayResendConfirmation(sentAt: readonly Date[], now: Date): boolean {
  if (sentAt.length >= CONFIRMATION_MAX) return false;
  const last = Math.max(...sentAt.map((date) => date.getTime()), Number.NEGATIVE_INFINITY);
  return now.getTime() - last >= CONFIRMATION_INTERVAL_MINUTES * 60_000;
}
