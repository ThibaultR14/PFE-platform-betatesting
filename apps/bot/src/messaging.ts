import type { APIActionRowComponent, APIComponentInMessageActionRow } from "discord.js";

/** Un fichier joint à un message privé (pièce jointe Discord). */
export interface DmFile {
  /** Nom affiché par Discord, extension comprise : elle décide de l'aperçu (PDF, image). */
  name: string;
  data: Uint8Array;
}

/**
 * Un message privé du bot : texte, éventuellement une ou plusieurs rangées de boutons, et des
 * fichiers joints.
 */
export interface DmMessage {
  content: string;
  components: APIActionRowComponent<APIComponentInMessageActionRow>[];
  files?: DmFile[];
}

/**
 * Envoie un message privé à un utilisateur Discord. Le vrai client discord.js l'implémente
 * (`discord/dm.ts`), et les tests passent un faux.
 */
export interface DmSender {
  send(discordUserId: string, message: DmMessage): Promise<void>;
}

/**
 * Le bot ne peut pas écrire à cet utilisateur : messages privés fermés, aucun serveur en commun,
 * ou compte supprimé. Réessayer ne changerait rien.
 */
export class DmUnavailableError extends Error {
  constructor(
    readonly discordUserId: string,
    readonly reason: string,
  ) {
    super(`Impossible d'écrire en privé à ${discordUserId} : ${reason}`);
    this.name = "DmUnavailableError";
  }
}

/** Texte d'une erreur d'envoi, pour le journal `OutboundMessage.error`. */
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
