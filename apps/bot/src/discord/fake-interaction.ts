import type { APIModalInteractionResponseCallbackData } from "discord.js";
import { vi } from "vitest";
import type {
  ButtonInteraction,
  FormInteraction,
  MessageUpdate,
  ModalInteraction,
  SelectInteraction,
} from "./buttons";
import type { CommandInteraction, GuildContext, InteractionReply } from "./commands";

/** Où a lieu une fausse interaction. Par défaut : en message privé avec le bot. */
export interface FakeGuild {
  guildId?: string | null;
  channelId?: string | null;
  /** Droits du membre (`PermissionFlagsBits`) ; `null` : pas sur un serveur. */
  permissions?: readonly bigint[] | null;
  /** Le bot est-il membre du serveur ? Par défaut : oui dès qu'il y a un serveur. */
  botInGuild?: boolean;
}

/** Contexte de serveur d'une fausse interaction. */
export function fakeGuildContext(guild: FakeGuild = {}): GuildContext {
  const guildId = guild.guildId ?? null;
  const permissions = guild.permissions === undefined ? null : guild.permissions;
  return {
    guildId,
    channelId: guild.channelId ?? (guildId ? "500000000000000001" : "600000000000000001"),
    memberPermissions: permissions
      ? { has: (permission) => permissions.includes(permission) }
      : null,
    inCachedGuild: () => guild.botInGuild ?? guildId !== null,
  };
}

function fakeReplies() {
  const reply = vi.fn(async (_options: InteractionReply): Promise<unknown> => undefined);
  const followUp = vi.fn(async (_options: InteractionReply): Promise<unknown> => undefined);
  return { reply, followUp };
}

function fakeUser(id: string | undefined) {
  return { id: id ?? "300000000000000001", displayName: "Alice" };
}

/** Fausse interaction pour les tests (fichier importé uniquement par les *.test.ts). */
export function fakeInteraction(
  commandName: string,
  state: { replied?: boolean; deferred?: boolean; userId?: string; guild?: FakeGuild } = {},
) {
  const { reply, followUp } = fakeReplies();
  const showModal = fakeShowModal();
  const interaction: CommandInteraction = {
    commandName,
    user: fakeUser(state.userId),
    ...fakeGuildContext(state.guild),
    replied: state.replied ?? false,
    deferred: state.deferred ?? false,
    reply,
    followUp,
    showModal,
  };
  return { interaction, reply, followUp, showModal };
}

function fakeShowModal() {
  return vi.fn(
    async (_modal: APIModalInteractionResponseCallbackData): Promise<unknown> => undefined,
  );
}

interface ComponentOptions {
  userId?: string;
  messageContent?: string;
  guild?: FakeGuild;
}

/** Ce qui est commun aux fausses interactions de composants. */
function fakeComponent(customId: string, options: ComponentOptions) {
  const { reply, followUp } = fakeReplies();
  const update = vi.fn(async (_options: MessageUpdate): Promise<unknown> => undefined);
  const base = {
    customId,
    user: fakeUser(options.userId),
    ...fakeGuildContext(options.guild),
    message: { content: options.messageContent ?? "Message d'origine" },
    replied: false,
    deferred: false,
    reply,
    followUp,
    update,
  };
  return { base, reply, followUp, update };
}

/** Fausse interaction de bouton pour les tests. */
export function fakeButtonInteraction(customId: string, options: ComponentOptions = {}) {
  const { base, ...mocks } = fakeComponent(customId, options);
  const showModal = fakeShowModal();
  const interaction: ButtonInteraction = { ...base, showModal };
  return { interaction, showModal, ...mocks };
}

/** Fausse interaction de menu de sélection pour les tests. */
export function fakeSelectInteraction(
  customId: string,
  values: readonly string[],
  options: ComponentOptions = {},
) {
  const { base, ...mocks } = fakeComponent(customId, options);
  const showModal = fakeShowModal();
  const interaction: SelectInteraction = { ...base, values, showModal };
  return { interaction, showModal, ...mocks };
}

/** Fausse fenêtre de saisie envoyée pour les tests : `fields` donne le texte de chaque champ. */
export function fakeModalInteraction(
  customId: string,
  fields: Record<string, string>,
  options: ComponentOptions = {},
) {
  const { base, ...mocks } = fakeComponent(customId, options);
  const interaction: ModalInteraction = {
    ...base,
    fields: { getTextInputValue: (id) => fields[id] ?? "" },
  };
  return { interaction, ...mocks };
}

/**
 * Fausse fenêtre de saisie envoyée, ouverte depuis une commande : sans message à modifier
 * (`message` et `update` n'existent pas).
 */
export function fakeFormInteraction(
  customId: string,
  fields: Record<string, string>,
  options: { userId?: string } = {},
) {
  const { reply, followUp } = fakeReplies();
  const interaction: FormInteraction = {
    customId,
    user: fakeUser(options.userId),
    ...fakeGuildContext(),
    replied: false,
    deferred: false,
    reply,
    followUp,
    fields: { getTextInputValue: (id) => fields[id] ?? "" },
  };
  return { interaction, reply, followUp };
}
