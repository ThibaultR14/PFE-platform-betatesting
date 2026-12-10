import { EmailRejectedError, type EmailSender } from "./sender";

const RESEND_URL = "https://api.resend.com/emails";
/** Au-delà, l'envoi est abandonné et la tâche réessayée plus tard. */
const TIMEOUT_MS = 15_000;

export interface ResendConfig {
  apiKey: string;
  /** Expéditeur, ex. `Pipette <bot@mondomaine.fr>` (domaine vérifié chez Resend). */
  from: string;
}

/**
 * Envoie les emails par l'API Resend (`POST /emails`), avec `fetch` : pas de dépendance en plus.
 * - réponse 2xx : envoyé ;
 * - 4xx autre que 429 : `EmailRejectedError`, un nouvel essai donnerait le même refus ;
 * - 429, 5xx, délai dépassé, réseau : erreur ordinaire, la tâche sera réessayée.
 * La clé d'idempotence part dans l'en-tête `Idempotency-Key` : Resend la garde 24 h.
 */
export function resendEmailSender(
  { apiKey, from }: ResendConfig,
  fetchImpl: typeof fetch = fetch,
): EmailSender {
  return {
    async send({ to, subject, text, idempotencyKey }) {
      const response = await fetchImpl(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ from, to: [to], subject, text }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return;

      const reason = await errorMessage(response);
      if (response.status >= 400 && response.status < 500 && response.status !== 429) {
        throw new EmailRejectedError(response.status, reason);
      }
      throw new Error(`Resend indisponible (${response.status}) : ${reason}`);
    },
  };
}

/** Le message d'erreur de Resend (`{ message }`), ou le début du corps de la réponse. */
async function errorMessage(response: Response): Promise<string> {
  const body = await response.text().catch(() => "");
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === "object" && "message" in parsed) {
      return String(parsed.message);
    }
  } catch {
    // Pas du JSON : on garde le texte brut.
  }
  return body.slice(0, 200) || response.statusText;
}
