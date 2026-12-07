import { t } from "@microbeta/i18n";
import { campaignPicker, panelHeader, testerPanel } from "../../tester/message";
import type { TesterDeps } from "../tester/handlers";
import { ephemeral, slashCommand, type BotCommand } from "./types";

/**
 * `/aide` : présente le bot et ses commandes, puis les boutons de base de la campagne en cours.
 * Plusieurs campagnes : un menu pour choisir celle dont on veut les boutons.
 */
export function aide(deps: Pick<TesterDeps, "ongoing">): BotCommand {
  return {
    data: slashCommand(t("bot.commands.aide.name"), t("bot.commands.aide.description")).toJSON(),
    async execute(interaction) {
      const help = t("bot.help.body", { appName: t("app.name") });
      const campaigns = await deps.ongoing(interaction.user.id);
      const [only] = campaigns;
      if (!only) {
        await interaction.reply(ephemeral(help));
      } else if (campaigns.length === 1) {
        await interaction.reply(
          ephemeral(
            `${help}\n\n${panelHeader(only.campaignName, only.ownerName)}`,
            testerPanel(only.testerId, only.status),
          ),
        );
      } else {
        await interaction.reply(
          ephemeral(`${help}\n\n${t("bot.tester.pick.panel")}`, [
            campaignPicker("panel", campaigns),
          ]),
        );
      }
    },
  };
}
