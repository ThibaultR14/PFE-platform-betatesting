import type { TesterEmailError } from "@microbeta/core";

/**
 * Réponse de l'action « J'accepte » quand elle ne redirige pas : l'email tapé est invalide. La
 * session Discord est gardée, le testeur corrige sans se reconnecter.
 */
export type ConsentFormState = null | {
  status: "invalidEmail";
  error: TesterEmailError;
  email: string;
};
