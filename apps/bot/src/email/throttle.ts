import { createSpacing, type SpacingOptions } from "../spacing";
import type { EmailSender } from "./sender";

/** Resend accepte 10 requêtes par seconde pour toute l'équipe : on reste nettement en dessous. */
export const EMAIL_INTERVAL_MS = 250;

/** Enveloppe un `EmailSender` : un email à la fois, espacés. Une seule instance pour tout le bot. */
export function throttleEmails(
  sender: EmailSender,
  { intervalMs = EMAIL_INTERVAL_MS, ...clock }: Partial<SpacingOptions> = {},
): EmailSender {
  const inTurn = createSpacing({ intervalMs, ...clock });
  return { send: (email) => inTurn(() => sender.send(email)) };
}
