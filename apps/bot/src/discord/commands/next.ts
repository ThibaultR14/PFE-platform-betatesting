import { t } from "@microbeta/i18n";
import { campaignPicker, nextNowContent } from "../../tester/message";
import type { TesterDeps } from "../tester/handlers";
import { ephemeral, slashCommand, type BotCommand } from "./types";

/**
 * `/suivant` (#105) : envoie tout de suite le micro-test suivant de la campagne en cours, sans
 * attendre le délai entre deux micro-tests. S'il participe à plusieurs campagnes, un menu lui
 * demande laquelle. Le micro-test arrive par la tâche `send-microtest`, en message privé.
 */
export function suivant(deps: Pick<TesterDeps, "ongoing" | "nextNow">): BotCommand {
  return {
    data: slashCommand(
      t("bot.commands.suivant.name"),
      t("bot.commands.suivant.description"),
    ).toJSON(),
    async execute(interaction) {
      const campaigns = await deps.ongoing(interaction.user.id);
      const [only] = campaigns;
      if (!only) {
        await interaction.reply(ephemeral(t("bot.tester.noCampaign")));
      } else if (campaigns.length === 1) {
        const result = await deps.nextNow(only.testerId, interaction.user.id);
        await interaction.reply(ephemeral(nextNowContent(result)));
      } else {
        await interaction.reply(
          ephemeral(t("bot.tester.pick.next"), [campaignPicker("next", campaigns)]),
        );
      }
    },
  };
}
