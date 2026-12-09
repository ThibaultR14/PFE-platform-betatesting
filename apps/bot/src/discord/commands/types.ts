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
 * Ce que les commandes utilisent d'une `ChatInputCommandInteraction` discord.js.
 * Un sous-ensemble, pour pouvoir passer une fausse interaction dans les tests.
 */
export interface CommandInteraction {
  readonly commandName: string;
  /** L'utilisateur Discord qui a lancé la commande. */
  readonly user: { readonly id: string };
  readonly replied: boolean;
  readonly deferred: boolean;
  reply(options: EphemeralReply): Promise<unknown>;
  followUp(options: EphemeralReply): Promise<unknown>;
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
