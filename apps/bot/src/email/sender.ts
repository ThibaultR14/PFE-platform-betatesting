/** Un email en texte brut. */
export interface Email {
  to: string;
  subject: string;
  text: string;
  /**
   * Clé d'idempotence : deux envois avec la même clé ne partent qu'une fois. Une tâche réessayée
   * après un envoi réussi ne renvoie donc pas l'email.
   */
  idempotencyKey: string;
}

/** Envoie un email. Resend l'implémente (`resend.ts`), et les tests passent un faux. */
export interface EmailSender {
  send(email: Email): Promise<void>;
}

/**
 * Le service d'email refuse la requête elle-même (4xx autre que 429 : adresse invalide, domaine
 * d'envoi pas vérifié…). Réessayer donnerait le même refus : la tâche part en échec définitif.
 */
export class EmailRejectedError extends Error {
  constructor(
    readonly status: number,
    readonly reason: string,
  ) {
    super(`Email refusé (${status}) : ${reason}`);
    this.name = "EmailRejectedError";
  }
}
