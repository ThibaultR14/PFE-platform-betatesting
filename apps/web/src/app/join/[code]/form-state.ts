import type { EmailSignupErrors, TesterEmailError } from "@microbeta/core";

/**
 * Réponse de l'action « J'accepte » quand elle ne redirige pas : l'email tapé est invalide. La
 * session Discord est gardée, le testeur corrige sans se reconnecter.
 */
export type ConsentFormState = null | {
  status: "invalidEmail";
  error: TesterEmailError;
  email: string;
};

/** Réponse de « Continuer par email » (#107) quand un champ est à corriger : le reste est gardé. */
export type EmailSignupFormState = null | {
  errors: EmailSignupErrors;
  name: string;
  email: string;
};
