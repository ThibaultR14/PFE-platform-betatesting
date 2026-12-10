import { DiscordAPIError, RESTJSONErrorCodes, type Client } from "discord.js";
import { DmRejectedError, DmUnavailableError, type DmMessage, type DmSender } from "../messaging";

/** Codes Discord qui veulent dire « impossible d'écrire à cet utilisateur », définitivement. */
const UNAVAILABLE_CODES: ReadonlySet<number | string> = new Set([
  RESTJSONErrorCodes.CannotSendMessagesToThisUser,
  RESTJSONErrorCodes.CannotSendMessagesToThisUserDueToHavingNoMutualGuilds,
  RESTJSONErrorCodes.UnknownUser,
]);

/**
 * Trie une erreur discord.js :
 * - `DmUnavailableError` : impossible d'écrire à cet utilisateur (messages privés fermés…) ;
 * - `DmRejectedError` : Discord refuse la requête (autre 4xx), un nouvel essai n'y changerait rien ;
 * - sinon l'erreur d'origine, passagère : 429 (`RateLimitError`), 5xx (`HTTPError`), délai dépassé,
 *   réseau. La tâche sera réessayée.
 */
export function toDmError(discordUserId: string, error: unknown): unknown {
  if (!(error instanceof DiscordAPIError)) return error;
  const reason = `${error.code} ${error.message}`;
  if (UNAVAILABLE_CODES.has(error.code)) return new DmUnavailableError(discordUserId, reason);
  if (error.status >= 400 && error.status < 500 && error.status !== 429) {
    return new DmRejectedError(discordUserId, reason, { cause: error });
  }
  return error;
}

export function discordDmSender(client: Client): DmSender {
  return {
    async send(discordUserId, message) {
      try {
        await client.users.send(discordUserId, toMessageOptions(message));
      } catch (error) {
        throw toDmError(discordUserId, error);
      }
    },
  };
}

/** Le message au format discord.js : les fichiers deviennent des pièces jointes. */
export function toMessageOptions({ content, components, files }: DmMessage) {
  return {
    content,
    components,
    ...(files?.length
      ? { files: files.map(({ name, data }) => ({ name, attachment: Buffer.from(data) })) }
      : {}),
  };
}
