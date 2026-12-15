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
 * - 409 `invalid_idempotent_request` : la clé a déjà servi avec un autre contenu, donc l'email est
 *   déjà parti. C'est le cas d'une tâche rejouée après un envoi réussi : le lien signé change à
 *   chaque essai. Compté comme envoyé ;
 * - 409 `concurrent_idempotent_requests`, 429, 5xx, délai dépassé, réseau : erreur ordinaire, la
 *   tâche sera réessayée ;
 * - autre 4xx : `EmailRejectedError`, un nouvel essai donnerait le même refus.
 * La clé d'idempotence part dans l'en-tête `Idempotency-Key` : Resend la garde 24 h.
 */
export function resendEmailSender(
  { apiKey, from }: ResendConfig,
  fetchImpl: typeof fetch = fetch,
): EmailSender {
  return {
    async send({ to, subject, text, html, idempotencyKey }) {
      const response = await fetchImpl(RESEND_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ from, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return;

      const { name, reason } = await readError(response);
      if (name === "invalid_idempotent_request") return;
      const temporary =
        response.status === 429 ||
        response.status >= 500 ||
        name === "concurrent_idempotent_requests";
      if (response.status >= 400 && !temporary) {
        throw new EmailRejectedError(response.status, reason);
      }
      throw new Error(`Resend indisponible (${response.status}) : ${reason}`);
    },
  };
}

/** L'erreur de Resend (`{ name, message }`), ou le début du corps de la réponse. */
async function readError(response: Response): Promise<{ name: string | null; reason: string }> {
  const body = await response.text().catch(() => "");
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === "object" && "message" in parsed) {
      return {
        name: "name" in parsed ? String(parsed.name) : null,
        reason: String(parsed.message),
      };
    }
  } catch {
    // Pas du JSON : on garde le texte brut.
  }
  return { name: null, reason: body.slice(0, 200) || response.statusText };
}
