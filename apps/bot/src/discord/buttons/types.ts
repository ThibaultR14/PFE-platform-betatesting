import type { APIModalInteractionResponseCallbackData } from "discord.js";
import type { ActionRow, GuildContext, InteractionReply, InteractionUser } from "../commands/types";

/**
 * Nouveau contenu d'un message modifié après un clic : ses composants sont remplacés (`[]` les
 * retire, un panneau de boutons de base peut basculer de « Pause » à « Reprendre »).
 */
export interface MessageUpdate {
  content: string;
  components: ActionRow[];
}

/**
 * Ce qu'ont toutes les interactions traitées par préfixe de `customId` : qui a agi, et de quoi lui
 * répondre. Un sous-ensemble des interactions discord.js, pour pouvoir passer une fausse
 * interaction dans les tests.
 */
export interface BaseComponentInteraction extends GuildContext {
  readonly customId: string;
  readonly user: InteractionUser;
  readonly replied: boolean;
  readonly deferred: boolean;
  reply(options: InteractionReply): Promise<unknown>;
  /** Message en complément (éphémère ou public), quand l'interaction a déjà reçu une réponse. */
  followUp(options: InteractionReply): Promise<unknown>;
}

/**
 * Interaction d'un composant posé sur un message (bouton, menu de sélection, fenêtre de saisie
 * ouverte depuis un message) : elle peut modifier ce message.
 */
export interface ComponentInteraction extends BaseComponentInteraction {
  /** Le message qui porte le composant. */
  readonly message: { readonly content: string };
  /** Modifie le message qui porte le composant (vaut réponse à l'interaction). */
  update(options: MessageUpdate): Promise<unknown>;
}

export interface ButtonInteraction extends ComponentInteraction {
  /** Ouvre une fenêtre de saisie : seulement en toute première réponse à l'interaction. */
  showModal(modal: APIModalInteractionResponseCallbackData): Promise<unknown>;
}

export interface SelectInteraction extends ComponentInteraction {
  /** Valeurs des choix sélectionnés. */
  readonly values: readonly string[];
  /** Ouvre une fenêtre de saisie : seulement en toute première réponse à l'interaction. */
  showModal(modal: APIModalInteractionResponseCallbackData): Promise<unknown>;
}

/** Fenêtre de saisie envoyée, ouverte depuis un message : son envoi peut modifier ce message. */
export interface ModalInteraction extends ComponentInteraction {
  readonly fields: { getTextInputValue(customId: string): string };
}

/**
 * Fenêtre de saisie envoyée, ouverte depuis un message ou depuis une commande. Dans ce second cas,
 * il n'y a pas de message à modifier : on ne peut que répondre.
 */
export interface FormInteraction extends BaseComponentInteraction {
  readonly fields: { getTextInputValue(customId: string): string };
}

/** Handler d'un type de composant, choisi par le préfixe de son `customId`. */
export interface ComponentHandler<I extends BaseComponentInteraction> {
  /** Préfixe du `customId` traité par ce handler (voir `custom-id.ts`). */
  prefix: string;
  /** `arg` : la partie du `customId` après le préfixe. */
  execute(interaction: I, arg: string): Promise<void>;
}

export type BotButton = ComponentHandler<ButtonInteraction>;
export type BotSelect = ComponentHandler<SelectInteraction>;
export type BotModal = ComponentHandler<ModalInteraction>;
/** Fenêtre de saisie qui ne touche pas au message : utilisable aussi depuis une commande. */
export type BotForm = ComponentHandler<FormInteraction>;
