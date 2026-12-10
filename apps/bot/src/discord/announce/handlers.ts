import { t, type MessageKey } from "@microbeta/i18n";
import { PermissionFlagsBits } from "discord.js";
import type { AnnounceableCampaign, Announcement, AnnounceRequest } from "../../announce/announce";
import { buildAnnouncement, participateContent } from "../../announce/message";
import type { ParticipateRequest, ParticipateResult } from "../../announce/participate";
import type { BotButton, BotSelect } from "../buttons/types";
import { ephemeral, publicReply, type GuildContext } from "../commands/types";
import { ANNOUNCE_PICK_PREFIX, PARTICIPATE_PREFIX } from "./custom-id";

/**
 * Ce dont `/annonce-campagne`, son menu et le bouton « Participer » ont besoin : lectures et
 * écritures en BDD (injectées pour pouvoir tester sans BDD) et l'URL du site (confidentialité).
 */
export interface AnnounceDeps {
  campaigns(discordUserId: string): Promise<AnnounceableCampaign[]>;
  announce(request: AnnounceRequest): Promise<Announcement | null>;
  participate(request: ParticipateRequest): Promise<ParticipateResult>;
  webUrl: string | null;
}

/** Droit Discord exigé pour annoncer une campagne : « Gérer le serveur ». */
export const ANNOUNCE_PERMISSION = PermissionFlagsBits.ManageGuild;

export type AnnounceCheck =
  { ok: true; guildId: string; channelId: string } | { ok: false; refusal: MessageKey };

/**
 * Peut-on annoncer ici ? Sur un serveur, par un membre qui peut le gérer, le bot étant membre du
 * serveur (sinon il ne partagerait aucun serveur avec ceux qui cliquent, et ne pourrait pas leur
 * écrire). Revérifié à chaque fois : un admin peut ouvrir la commande à tous dans les réglages
 * d'intégration du serveur, malgré `default_member_permissions`.
 */
export function checkAnnounce(interaction: GuildContext): AnnounceCheck {
  const { guildId, channelId, memberPermissions } = interaction;
  if (!guildId || !channelId) return { ok: false, refusal: "bot.announce.notInGuild" };
  if (!memberPermissions?.has(ANNOUNCE_PERMISSION)) {
    return { ok: false, refusal: "bot.announce.notAdmin" };
  }
  if (!interaction.inCachedGuild()) return { ok: false, refusal: "bot.announce.botNotInGuild" };
  return { ok: true, guildId, channelId };
}

/**
 * Menu de `/annonce-campagne` (porteur de plusieurs campagnes) : tout est revérifié au choix. Le
 * menu éphémère est remplacé par la confirmation, puis l'annonce part en message public.
 */
export function announceSelect(deps: AnnounceDeps): BotSelect {
  return {
    prefix: ANNOUNCE_PICK_PREFIX,
    async execute(interaction) {
      const check = checkAnnounce(interaction);
      if (!check.ok) {
        await interaction.update({ content: t(check.refusal), components: [] });
        return;
      }
      const [campaignId] = interaction.values;
      const announcement = campaignId
        ? await deps.announce({
            campaignId,
            discordUserId: interaction.user.id,
            guildId: check.guildId,
            channelId: check.channelId,
          })
        : null;
      if (!announcement) {
        await interaction.update({ content: t("bot.announce.unavailable"), components: [] });
        return;
      }
      await interaction.update({ content: t("bot.announce.published"), components: [] });
      const { content, components } = buildAnnouncement(announcement, deps.webUrl);
      await interaction.followUp(publicReply(content, components));
    },
  };
}

/**
 * Bouton « Participer » (`participate:<campaignId>`) : inscrit le membre qui clique, puis lui répond
 * en éphémère. Le message privé d'accueil part par la tâche `send-welcome`.
 */
export function participateButton(deps: Pick<AnnounceDeps, "participate">): BotButton {
  return {
    prefix: PARTICIPATE_PREFIX,
    async execute(interaction, campaignId) {
      const result = await deps.participate({
        campaignId,
        discordUserId: interaction.user.id,
        displayName: interaction.user.displayName,
      });
      await interaction.reply(ephemeral(participateContent(result)));
    },
  };
}

/** Composants de l'annonce : le bouton « Participer » et le menu de choix de la campagne. */
export function announceComponents(deps: AnnounceDeps): {
  buttons: BotButton[];
  selects: BotSelect[];
} {
  return { buttons: [participateButton(deps)], selects: [announceSelect(deps)] };
}
