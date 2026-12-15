/** Sujet et contenu d'un email, en texte brut et, pour les testeurs par email (#107), en HTML. */
export interface EmailContent {
  subject: string;
  text: string;
  html?: string;
}

export interface Email extends EmailContent {
  to: string;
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
