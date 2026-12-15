import type { Email, EmailSender } from "./email/sender";

/** Faux service d'email pour les tests : garde ce qui part, ou échoue avec `error`. */
export function fakeEmail(error?: Error): { email: EmailSender; sent: Email[] } {
  const sent: Email[] = [];
  return {
    sent,
    email: {
      async send(message) {
        if (error) throw error;
        sent.push(message);
      },
    },
  };
}

/** Pour les tests d'un testeur Discord : écrire par email serait une erreur. */
export const noEmail: EmailSender = {
  async send({ to }) {
    throw new Error(`Email inattendu à ${to}`);
  },
};
