import {
  ApplicationIntegrationType,
  InteractionContextType,
  MessageFlags,
  SlashCommandBuilder,
  type APIActionRowComponent,
  type APIComponentInMessageActionRow,
  type APIModalInteractionResponseCallbackData,
  type RESTPostAPIChatInputApplicationCommandsJSONBody,
} from "discord.js";

/** Une rangée de boutons ou un menu de sélection, sous un message. */
export type ActionRow = APIActionRowComponent<APIComponentInMessageActionRow>;

/** Réponse visible par le seul utilisateur qui a lancé la commande, avec ou sans boutons. */
export interface EphemeralReply {
  content: string;
  flags: MessageFlags.Ephemeral;
  components?: ActionRow[];
}

export function ephemeral(content: string, components?: ActionRow[]): EphemeralReply {
  return components
    ? { content, flags: MessageFlags.Ephemeral, components }
    : { content, flags: MessageFlags.Ephemeral };
}

/**
 * Message visible par tout le salon (l'annonce d'une campagne, #29). Aucune mention ne notifie :
 * un `@everyone` écrit par le porteur dans sa description reste du texte.
 */
export interface PublicReply {
  content: string;
  components: ActionRow[];
  allowedMentions: { parse: [] };
}

export function publicReply(content: string, components: ActionRow[]): PublicReply {
  return { content, components, allowedMentions: { parse: [] } };
}

/** Réponse à une interaction : éphémère, ou publique dans le salon. */
export type InteractionReply = EphemeralReply | PublicReply;

/** L'utilisateur Discord qui a agi. */
export interface InteractionUser {
  readonly id: string;
  /** Nom affiché (global, sinon le pseudo) : le `displayName` d'un testeur qui s'inscrit. */
  readonly displayName: string;
}

/** Où a lieu l'interaction, et ce qu'y peut le membre (présent sur toutes les interactions). */
export interface GuildContext {
  /** `null` en message privé. */
  readonly guildId: string | null;
  readonly channelId: string | null;
  /** Droits du membre dans le salon, `null` en message privé. */
  readonly memberPermissions: { has(permission: bigint): boolean } | null;
  /**
   * Vrai si le bot est membre du serveur : avec l'intent `Guilds`, il a en cache tous ses serveurs.
   * Faux pour une application ajoutée sans le scope `bot` (commandes seules).
   */
  inCachedGuild(): boolean;
}

/**
 * Ce que les commandes utilisent d'une `ChatInputCommandInteraction` discord.js.
 * Un sous-ensemble, pour pouvoir passer une fausse interaction dans les tests.
 */
export interface CommandInteraction extends GuildContext {
  readonly commandName: string;
  /** L'utilisateur Discord qui a lancé la commande. */
  readonly user: InteractionUser;
  readonly replied: boolean;
  readonly deferred: boolean;
  reply(options: InteractionReply): Promise<unknown>;
  followUp(options: InteractionReply): Promise<unknown>;
  /** Ouvre une fenêtre de saisie : seulement en toute première réponse à la commande. */
  showModal(modal: APIModalInteractionResponseCallbackData): Promise<unknown>;
}

export interface BotCommand {
  /** Déclaration envoyée à Discord. */
  data: RESTPostAPIChatInputApplicationCommandsJSONBody;
  execute(interaction: CommandInteraction): Promise<void>;
}

/**
 * Base commune des slash commands : utilisables sur un serveur et en message privé avec le bot.
 * Le nom et la description viennent de l'i18n.
 */
export function slashCommand(name: string, description: string): SlashCommandBuilder {
  return new SlashCommandBuilder()
    .setName(name)
    .setDescription(description)
    .setContexts(InteractionContextType.Guild, InteractionContextType.BotDM)
    .setIntegrationTypes(ApplicationIntegrationType.GuildInstall);
}
