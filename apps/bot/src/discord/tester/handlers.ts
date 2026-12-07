import type { TesterAction } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { OngoingCampaign, TesterOverview } from "../../tester/overview";
import {
  infoContent,
  panelHeader,
  statusChangeContent,
  stopConfirmation,
  testerPanel,
  untilContent,
  whereContent,
} from "../../tester/message";
import type { ChangeStatusResult } from "../../tester/status";
import type { BotButton, BotSelect, ComponentInteraction } from "../buttons/types";
import { ephemeral } from "../commands/types";
import {
  CAMPAIGN_PICK_PREFIX,
  INFO_PREFIX,
  parsePickAction,
  PAUSE_PREFIX,
  RESUME_PREFIX,
  STOP_CONFIRM_PREFIX,
  STOP_PREFIX,
  UNTIL_PREFIX,
  WHERE_PREFIX,
} from "./custom-id";

/**
 * Ce dont les boutons de base et les commandes ont besoin : lectures et écriture en BDD (injectées
 * pour pouvoir tester sans BDD) et l'URL du site (lien de confidentialité).
 */
export interface TesterDeps {
  overview(testerId: string): Promise<TesterOverview | null>;
  changeStatus(
    testerId: string,
    discordUserId: string,
    action: TesterAction,
  ): Promise<ChangeStatusResult>;
  ongoing(discordUserId: string): Promise<OngoingCampaign[]>;
  webUrl: string | null;
  now?: () => Date;
}

/**
 * Le testeur du bouton, s'il existe encore et appartient à la personne qui clique. Sinon, la
 * réponse éphémère est déjà partie et le résultat vaut `null`.
 */
async function ownOverview(
  interaction: ComponentInteraction,
  deps: TesterDeps,
  testerId: string,
): Promise<TesterOverview | null> {
  const overview = await deps.overview(testerId);
  if (!overview) {
    await interaction.reply(ephemeral(t("bot.tester.unknown")));
    return null;
  }
  if (overview.discordUserId !== interaction.user.id) {
    await interaction.reply(ephemeral(t("bot.tester.notYou")));
    return null;
  }
  if (overview.status === "OPTED_OUT") {
    await interaction.reply(
      ephemeral(t("bot.tester.optedOut", { campaignName: overview.campaign.name })),
    );
    return null;
  }
  return overview;
}

/** Bouton d'information : réponse éphémère calculée à partir des données à jour. */
function infoButton(
  prefix: string,
  deps: TesterDeps,
  content: (overview: TesterOverview) => string,
): BotButton {
  return {
    prefix,
    async execute(interaction, testerId) {
      const overview = await ownOverview(interaction, deps, testerId);
      if (overview) await interaction.reply(ephemeral(content(overview)));
    },
  };
}

/**
 * ⏸ et ▶️ : changent le statut. Si le testeur est (désormais) en pause ou actif, le panneau du
 * message bascule sur le bon bouton, et une confirmation éphémère suit. Sinon : réponse éphémère.
 */
function statusButton(prefix: string, action: "pause" | "resume", deps: TesterDeps): BotButton {
  return {
    prefix,
    async execute(interaction, testerId) {
      const result = await deps.changeStatus(testerId, interaction.user.id, action);
      const content = statusChangeContent(action, result);
      if (
        (result.status === "changed" || result.status === "unchanged") &&
        (result.testerStatus === "ACTIVE" || result.testerStatus === "PAUSED")
      ) {
        await interaction.update({
          content: interaction.message.content,
          components: testerPanel(testerId, result.testerStatus),
        });
        await interaction.followUp(ephemeral(content));
        return;
      }
      await interaction.reply(ephemeral(content));
    },
  };
}

/** 🛑 : ne désinscrit pas encore, demande une confirmation (un clic de travers serait définitif). */
function stopButton(deps: TesterDeps): BotButton {
  return {
    prefix: STOP_PREFIX,
    async execute(interaction, testerId) {
      const overview = await ownOverview(interaction, deps, testerId);
      if (!overview) return;
      const { content, components } = stopConfirmation(testerId, overview.campaign.name);
      await interaction.reply(ephemeral(content, components));
    },
  };
}

/** « Oui, quitter la campagne » : désinscrit, et le message de confirmation devient le résultat. */
function stopConfirmButton(deps: TesterDeps): BotButton {
  return {
    prefix: STOP_CONFIRM_PREFIX,
    async execute(interaction, testerId) {
      const result = await deps.changeStatus(testerId, interaction.user.id, "stop");
      const content = statusChangeContent("stop", result);
      if (result.status === "changed" || result.status === "unchanged") {
        await interaction.update({ content, components: [] });
        return;
      }
      await interaction.reply(ephemeral(content));
    },
  };
}

/**
 * Menu de choix de la campagne (commandes, quand le compte participe à plusieurs campagnes) :
 * affiche le panneau de la campagne choisie, ou y applique l'action. Le message éphémère du menu
 * est remplacé par le résultat.
 */
function campaignSelect(deps: TesterDeps): BotSelect {
  return {
    prefix: CAMPAIGN_PICK_PREFIX,
    async execute(interaction, arg) {
      const action = parsePickAction(arg);
      const testerId = interaction.values[0];
      if (!action || !testerId) {
        await interaction.reply(ephemeral(t("bot.errors.unknownButton")));
        return;
      }
      if (action === "panel") {
        const overview = await ownOverview(interaction, deps, testerId);
        if (!overview) return;
        await interaction.update({
          content: panelHeader(overview.campaign.name, overview.campaign.ownerName),
          components: testerPanel(testerId, overview.status),
        });
        return;
      }
      const result = await deps.changeStatus(testerId, interaction.user.id, action);
      await interaction.update({ content: statusChangeContent(action, result), components: [] });
    },
  };
}

/** Boutons de base de chaque campagne et menu de choix de la campagne. */
export function testerComponents(deps: TesterDeps): { buttons: BotButton[]; selects: BotSelect[] } {
  const now = () => deps.now?.() ?? new Date();
  return {
    buttons: [
      infoButton(INFO_PREFIX, deps, (overview) => infoContent(overview, deps.webUrl)),
      infoButton(UNTIL_PREFIX, deps, untilContent),
      infoButton(WHERE_PREFIX, deps, (overview) => whereContent(overview, now())),
      statusButton(PAUSE_PREFIX, "pause", deps),
      statusButton(RESUME_PREFIX, "resume", deps),
      stopButton(deps),
      stopConfirmButton(deps),
    ],
    selects: [campaignSelect(deps)],
  };
}
