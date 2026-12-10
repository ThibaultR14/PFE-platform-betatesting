import type { DurationSummary } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } from "discord.js";
import { ANNOUNCE_PICK_PREFIX, participateButtonId } from "../discord/announce/custom-id";
import type { ActionRow } from "../discord/commands/types";
import { cut, quote } from "../microtest/message";
import { DESCRIPTION_MAX, discordTimestamp } from "../tester/message";
import { noEmbed, PRIVACY_PATH } from "../welcome/message";
import type { AnnounceableCampaign, Announcement } from "./announce";
import type { ParticipateResult } from "./participate";

/**
 * Au-delà, le lien du produit n'est pas écrit dans l'annonce : coupé, il serait faux, et il ne
 * tiendrait pas dans les 2 000 caractères d'un message. Il reste dans le message privé d'accueil.
 */
export const ANNOUNCE_URL_MAX = 512;
/** Limite Discord du libellé d'un choix de menu. */
const OPTION_TEXT_MAX = 100;

/**
 * Annonce publique d'une campagne : qui cherche des testeurs et pour quoi, la description du
 * produit, la durée, la date limite, les liens, puis le bouton « Participer ». Les lignes sans
 * donnée sont omises.
 */
export function buildAnnouncement(
  announcement: Announcement,
  webUrl: string | null,
): { content: string; components: ActionRow[] } {
  const paragraphs = [
    t("bot.announce.title", {
      ownerName: announcement.ownerName,
      campaignName: announcement.campaignName,
    }),
    quote(announcement.productDescription, DESCRIPTION_MAX),
    lines([durationLine(announcement.duration), deadlineLine(announcement.deadline)]),
    lines(links(announcement.productUrl, webUrl)),
    t("bot.announce.callToAction"),
  ].filter((p): p is string => p !== null && p !== "");

  const button = new ButtonBuilder()
    .setCustomId(participateButtonId(announcement.campaignId))
    .setLabel(t("bot.announce.button"))
    .setStyle(ButtonStyle.Success);

  return {
    content: paragraphs.join("\n\n"),
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(button).toJSON()],
  };
}

/** Menu de choix de la campagne à annoncer : la valeur de chaque choix est l'id de la campagne. */
export function announcePicker(campaigns: readonly AnnounceableCampaign[]): ActionRow {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(ANNOUNCE_PICK_PREFIX)
    .setPlaceholder(t("bot.announce.pickPlaceholder"))
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      campaigns.map((campaign) => ({
        label: cut(campaign.name, OPTION_TEXT_MAX),
        value: campaign.id,
      })),
    );
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu).toJSON();
}

/** Réponse éphémère au clic sur « Participer ». */
export function participateContent(result: ParticipateResult): string {
  switch (result.status) {
    case "unknownCampaign":
      return t("bot.announce.unknownCampaign");
    case "joined":
      return `${t("bot.announce.joined")}\n${t("bot.announce.noDm")}`;
    case "alreadyInvited":
      return `${t("bot.announce.alreadyInvited")}\n${t("bot.announce.noDm")}`;
    case "alreadyJoined":
      return t("bot.announce.alreadyJoined", { campaignName: result.campaignName });
    case "optedOut":
      return t("bot.announce.optedOut", {
        campaignName: result.campaignName,
        ownerName: result.ownerName,
      });
    case "full":
      return t("bot.announce.full", { campaignName: result.campaignName });
    case "closed":
      return t(`bot.announce.closed.${result.campaignStatus}`, {
        campaignName: result.campaignName,
        ownerName: result.ownerName,
      });
  }
}

function durationLine({ count, minutesPerTest }: DurationSummary): string | null {
  if (count === 0) return null;
  if (count === 1) return t("bot.announce.durationOne", { minutes: minutesPerTest });
  return t("bot.announce.durationMany", { count, minutes: minutesPerTest });
}

function deadlineLine(deadline: Date | null): string | null {
  return deadline ? t("bot.announce.deadline", { date: discordTimestamp(deadline, "D") }) : null;
}

function links(productUrl: string | null, webUrl: string | null): (string | null)[] {
  return [
    productUrl && productUrl.length <= ANNOUNCE_URL_MAX
      ? t("bot.welcome.product", { url: noEmbed(productUrl) })
      : null,
    webUrl ? t("bot.welcome.privacy", { url: noEmbed(`${webUrl}${PRIVACY_PATH}`) }) : null,
  ];
}

function lines(parts: readonly (string | null)[]): string {
  return parts.filter((part): part is string => part !== null).join("\n");
}
