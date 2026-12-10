import { t } from "@microbeta/i18n";
import {
  ApplicationIntegrationType,
  InteractionContextType,
  SlashCommandBuilder,
} from "discord.js";
import { announcePicker, buildAnnouncement } from "../../announce/message";
import { ANNOUNCE_PERMISSION, checkAnnounce, type AnnounceDeps } from "../announce/handlers";
import { ephemeral, publicReply, type BotCommand } from "./types";

/**
 * `/annonce-campagne` (#29) : le porteur publie dans le salon l'annonce de sa campagne, avec le
 * bouton « Participer ». Seulement sur un serveur, et cachée par Discord aux membres qui ne peuvent
 * pas le gérer (revérifié à l'exécution, `checkAnnounce`). Le serveur et le salon sont enregistrés
 * sur la campagne.
 *
 * L'annonce est la réponse publique à la commande : elle passe sans permission du bot dans le salon.
 * Plusieurs campagnes lancées : un menu éphémère demande laquelle.
 */
export function annonce(deps: AnnounceDeps): BotCommand {
  return {
    data: new SlashCommandBuilder()
      .setName(t("bot.commands.annonce.name"))
      .setDescription(t("bot.commands.annonce.description"))
      .setContexts(InteractionContextType.Guild)
      .setIntegrationTypes(ApplicationIntegrationType.GuildInstall)
      .setDefaultMemberPermissions(ANNOUNCE_PERMISSION)
      .toJSON(),
    async execute(interaction) {
      const check = checkAnnounce(interaction);
      if (!check.ok) {
        await interaction.reply(ephemeral(t(check.refusal)));
        return;
      }
      const campaigns = await deps.campaigns(interaction.user.id);
      const [only] = campaigns;
      if (!only) {
        await interaction.reply(ephemeral(t("bot.announce.noCampaign")));
        return;
      }
      if (campaigns.length > 1) {
        await interaction.reply(ephemeral(t("bot.announce.pick"), [announcePicker(campaigns)]));
        return;
      }
      const announcement = await deps.announce({
        campaignId: only.id,
        discordUserId: interaction.user.id,
        guildId: check.guildId,
        channelId: check.channelId,
      });
      if (!announcement) {
        await interaction.reply(ephemeral(t("bot.announce.unavailable")));
        return;
      }
      const { content, components } = buildAnnouncement(announcement, deps.webUrl);
      await interaction.reply(publicReply(content, components));
    },
  };
}
