import {
  durationSummary,
  testerActionOutcome,
  testerJourney,
  type TesterAction,
} from "@microbeta/core";
import type { TesterStatus } from "@microbeta/db";
import { t, type MessageKey } from "@microbeta/i18n";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  type APIActionRowComponent,
  type APIComponentInMessageActionRow,
} from "discord.js";
import {
  askButtonId,
  campaignPickId,
  infoButtonId,
  nextButtonId,
  pauseButtonId,
  resumeButtonId,
  stopButtonId,
  stopConfirmButtonId,
  untilButtonId,
  whereButtonId,
  type PickAction,
} from "../discord/tester/custom-id";
import { cut, DISCORD_MESSAGE_MAX, formatDelay, quote } from "../microtest/message";
import { noEmbed, PRIVACY_PATH } from "../welcome/message";
import type { NextNowResult } from "./next-now";
import type { OngoingCampaign, TesterOverview } from "./overview";
import type { ChangeStatusResult } from "./status";

type ActionRow = APIActionRowComponent<APIComponentInMessageActionRow>;

/** La description du produit est coupée au-delà, dans « Qui es-tu ? ». */
export const DESCRIPTION_MAX = 500;
/** Un titre de micro-test est coupé au-delà. */
const TITLE_MAX = 150;
/** Limite Discord du libellé et de la description d'un choix de menu. */
const OPTION_TEXT_MAX = 100;

/**
 * Horodatage Discord : affiché dans la langue et le fuseau horaire du testeur.
 * `D` : date (« 24 décembre 2026 ») ; `R` : relatif (« dans 3 jours »).
 */
export function discordTimestamp(date: Date, style: "D" | "R"): string {
  return `<t:${Math.floor(date.getTime() / 1000)}:${style}>`;
}

/**
 * Boutons de base d'une campagne, en deux rangées : ℹ️ ⏰ 📊, puis ⏸ (▶️ si le testeur est en
 * pause, inactif ou injoignable), ❓ (question au porteur) et 🛑.
 */
/**
 * Vrai si le testeur peut reprendre lui-même (pause, inactif #26, injoignable #30) : le panneau
 * montre alors ▶️ au lieu de ⏸.
 */
export function canResume(status: TesterStatus): boolean {
  return testerActionOutcome(status, "resume").kind === "change";
}

export function testerPanel(testerId: string, status: TesterStatus): ActionRow[] {
  const button = (id: string, label: MessageKey, style: ButtonStyle) =>
    new ButtonBuilder().setCustomId(id).setLabel(t(label)).setStyle(style);

  const pause = canResume(status)
    ? button(resumeButtonId(testerId), "bot.tester.button.resume", ButtonStyle.Success)
    : button(pauseButtonId(testerId), "bot.tester.button.pause", ButtonStyle.Secondary);

  return [
    new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        button(infoButtonId(testerId), "bot.tester.button.info", ButtonStyle.Secondary),
        button(untilButtonId(testerId), "bot.tester.button.until", ButtonStyle.Secondary),
        button(whereButtonId(testerId), "bot.tester.button.where", ButtonStyle.Secondary),
      )
      .toJSON(),
    new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        pause,
        button(askButtonId(testerId), "bot.tester.button.question", ButtonStyle.Primary),
        button(stopButtonId(testerId), "bot.tester.button.stop", ButtonStyle.Danger),
      )
      .toJSON(),
  ];
}

/**
 * Boutons du message de fin d'un micro-test : ⏭️ « Micro-test suivant » au-dessus du panneau quand
 * le suivant peut être demandé tout de suite (`offersNextNow`), sinon le panneau seul.
 */
export function completionComponents(
  testerId: string,
  status: TesterStatus,
  offerNext: boolean,
): ActionRow[] {
  const panel = testerPanel(testerId, status);
  if (!offerNext) return panel;
  const next = new ButtonBuilder()
    .setCustomId(nextButtonId(testerId))
    .setLabel(t("bot.tester.button.next"))
    .setStyle(ButtonStyle.Primary);
  return [new ActionRowBuilder<ButtonBuilder>().addComponents(next).toJSON(), ...panel];
}

/** Titre d'un panneau affiché seul (`/aide`, choix dans le menu). */
export function panelHeader(campaignName: string, ownerName: string): string {
  return t("bot.tester.panelHeader", { campaignName, ownerName });
}

/** Menu de choix de la campagne, quand le compte Discord participe à plusieurs. */
export function campaignPicker(
  action: PickAction,
  campaigns: readonly OngoingCampaign[],
): ActionRow {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(campaignPickId(action))
    .setPlaceholder(t("bot.tester.pickCampaign"))
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      campaigns.map((campaign) => ({
        label: cut(campaign.campaignName, OPTION_TEXT_MAX),
        description: cut(
          `${t(`bot.tester.status.${campaign.status}`)} · ${campaign.ownerName}`,
          OPTION_TEXT_MAX,
        ),
        value: campaign.testerId,
      })),
    );
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu).toJSON();
}

/** ℹ️ Qui es-tu ? : le bot, la campagne, son porteur, le produit et la confidentialité. */
export function infoContent({ campaign }: TesterOverview, webUrl: string | null): string {
  const links: string[] = [];
  if (campaign.productUrl) {
    links.push(t("bot.welcome.product", { url: noEmbed(campaign.productUrl) }));
  }
  if (webUrl) links.push(t("bot.welcome.privacy", { url: noEmbed(`${webUrl}${PRIVACY_PATH}`) }));

  return join([
    t("bot.tester.info", {
      appName: t("app.name"),
      campaignName: campaign.name,
      ownerName: campaign.ownerName,
    }),
    quote(campaign.productDescription, DESCRIPTION_MAX),
    links.join("\n"),
  ]);
}

/** ⏰ Jusqu'à quand ? : date limite, micro-tests restants et rythme d'envoi. */
export function untilContent(overview: TesterOverview): string {
  const { campaign } = overview;
  const journey = testerJourney(overview.microTests, overview.assignments, campaign.deadline);
  const minutes = durationSummary(overview.microTests).minutesPerTest;

  const lines = [
    campaign.deadline
      ? t("bot.tester.until.deadline", {
          campaignName: campaign.name,
          date: discordTimestamp(campaign.deadline, "D"),
          relative: discordTimestamp(campaign.deadline, "R"),
        })
      : t("bot.tester.until.noDeadline", { campaignName: campaign.name }),
  ];
  if (journey.remaining === 0) {
    lines.push(t("bot.tester.until.allDone"));
  } else {
    lines.push(
      journey.remaining === 1
        ? t("bot.tester.until.remainingOne", { minutes })
        : t("bot.tester.until.remainingMany", { count: journey.remaining, minutes }),
    );
  }
  if (journey.remaining > 1) {
    lines.push(t("bot.tester.until.cadence", { delay: formatDelay(campaign.cadenceHours) }));
  }
  return lines.join("\n");
}

/**
 * 📊 Où j'en suis ? : micro-tests terminés, celui en cours, le prochain envoi, et ce qui bloque
 * les envois (pause du testeur ou de la campagne, campagne terminée…).
 */
export function whereContent(overview: TesterOverview, now: Date): string {
  const { campaign } = overview;
  const journey = testerJourney(overview.microTests, overview.assignments, campaign.deadline);

  const lines = [
    t("bot.tester.where.completed", {
      campaignName: campaign.name,
      completed: journey.completed,
      total: journey.total,
    }),
  ];
  if (journey.current) {
    const { microTest, questionIndex } = journey.current;
    const count = microTest.questionCount;
    lines.push(
      t("bot.tester.where.current", {
        title: cut(microTest.title.trim(), TITLE_MAX),
        number: Math.min(questionIndex + 1, Math.max(count, 1)),
        count,
      }),
    );
  }

  const blocked = blockedLine(overview);
  if (journey.remaining === 0) lines.push(t("bot.tester.where.allDone"));
  else if (blocked) lines.push(blocked);
  else if (!journey.current) {
    const { nextAt } = journey;
    if (!nextAt) lines.push(t("bot.tester.where.noNext"));
    else if (nextAt.getTime() <= now.getTime()) lines.push(t("bot.tester.where.nextNow"));
    else lines.push(t("bot.tester.where.next", { relative: discordTimestamp(nextAt, "R") }));
  }
  return lines.join("\n");
}

/** Pourquoi rien ne part pour ce testeur, ou `null` si les envois suivent leur cours. */
function blockedLine({ status, campaign }: TesterOverview): string | null {
  if (status !== "ACTIVE") return stateLine(status, campaign.name);
  if (campaign.status === "DONE") return t("bot.tester.where.campaignDone");
  if (campaign.status !== "ACTIVE") {
    return t("bot.tester.where.campaignPaused", { ownerName: campaign.ownerName });
  }
  return null;
}

/** Statut du testeur expliqué en une phrase (tout sauf ACTIVE). */
function stateLine(status: TesterStatus, campaignName: string): string {
  switch (status) {
    case "INVITED":
    case "PAUSED":
    case "INACTIVE":
    case "UNREACHABLE":
      return t(`bot.tester.state.${status}`, { campaignName });
    case "OPTED_OUT":
      return t("bot.tester.optedOut", { campaignName });
    case "ACTIVE":
      return t("bot.tester.alreadyActive", { campaignName });
  }
}

/** Réponse à 🛑 : demande de confirmation, avec le bouton « Oui, quitter la campagne ». */
export function stopConfirmation(
  testerId: string,
  campaignName: string,
): { content: string; components: ActionRow[] } {
  const confirm = new ButtonBuilder()
    .setCustomId(stopConfirmButtonId(testerId))
    .setLabel(t("bot.tester.button.stopConfirm"))
    .setStyle(ButtonStyle.Danger);
  return {
    content: t("bot.tester.stopConfirm", { campaignName }),
    components: [new ActionRowBuilder<ButtonBuilder>().addComponents(confirm).toJSON()],
  };
}

/** Message après une pause, une reprise ou un stop, selon ce qui s'est passé. */
export function statusChangeContent(action: TesterAction, result: ChangeStatusResult): string {
  if (result.status === "unknownTester") return t("bot.tester.unknown");
  if (result.status === "notYou") return t("bot.tester.notYou");

  const { campaignName, ownerName, testerStatus } = result;
  if (result.status === "changed") {
    switch (action) {
      case "pause":
        return t("bot.tester.paused", { campaignName });
      case "resume":
        return t("bot.tester.resumed", { campaignName });
      case "stop":
        return `${t("bot.tester.stopped", { campaignName })}\n${t("bot.tester.stoppedData", { ownerName })}`;
    }
  }
  // Déjà dans le statut visé, ou action impossible dans ce statut : on décrit le statut actuel.
  return stateLine(testerStatus, campaignName);
}

/** Réponse à `/suivant` (#105), selon ce que la règle a décidé. */
export function nextNowContent(result: NextNowResult): string {
  if (result.status === "unknownTester") return t("bot.tester.unknown");
  if (result.status === "notYou") return t("bot.tester.notYou");

  const { outcome, campaignName, ownerName, testerStatus } = result;
  switch (outcome.kind) {
    case "sent":
      return t("bot.tester.next.sent", { campaignName });
    case "testerState":
      return stateLine(testerStatus, campaignName);
    case "campaignOver":
      return t("bot.tester.where.campaignDone");
    case "campaignPaused":
      return t("bot.tester.where.campaignPaused", { ownerName });
    case "inProgress": {
      const { microTest, questionIndex } = outcome;
      if (!microTest) return t("bot.tester.next.inProgressUntitled");
      const count = microTest.questionCount;
      return t("bot.tester.next.inProgress", {
        title: cut(microTest.title.trim(), TITLE_MAX),
        number: Math.min(questionIndex + 1, Math.max(count, 1)),
        count,
      });
    }
    case "allDone":
      return t("bot.tester.where.allDone");
    case "notReady":
      return t("bot.tester.next.notReady", { campaignName });
  }
}

/** Paragraphes non vides, séparés par une ligne vide, dans la limite d'un message Discord. */
function join(paragraphs: readonly (string | null)[]): string {
  const text = paragraphs.filter((p): p is string => p !== null && p !== "").join("\n\n");
  return cut(text, DISCORD_MESSAGE_MAX);
}
