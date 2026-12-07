import type { TesterAction } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { campaignPicker, statusChangeContent } from "../../tester/message";
import type { TesterDeps } from "../tester/handlers";
import { ephemeral, slashCommand, type BotCommand } from "./types";

/**
 * `/pause`, `/reprendre` et `/stop` : agissent sur la campagne en cours du testeur. S'il participe
 * à plusieurs campagnes, un menu lui demande laquelle. `/stop` désinscrit sans confirmation : la
 * commande tapée est déjà un geste volontaire (le bouton 🛑, lui, demande confirmation).
 */
export function testerCommand(
  name: "pause" | "reprendre" | "stop",
  action: TesterAction,
  deps: Pick<TesterDeps, "ongoing" | "changeStatus">,
): BotCommand {
  return {
    data: slashCommand(
      t(`bot.commands.${name}.name`),
      t(`bot.commands.${name}.description`),
    ).toJSON(),
    async execute(interaction) {
      const campaigns = await deps.ongoing(interaction.user.id);
      const [only] = campaigns;
      if (!only) {
        await interaction.reply(ephemeral(t("bot.tester.noCampaign")));
      } else if (campaigns.length === 1) {
        const result = await deps.changeStatus(only.testerId, interaction.user.id, action);
        await interaction.reply(ephemeral(statusChangeContent(action, result)));
      } else {
        await interaction.reply(
          ephemeral(t(`bot.tester.pick.${action}`), [campaignPicker(action, campaigns)]),
        );
      }
    },
  };
}
