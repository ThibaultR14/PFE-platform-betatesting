import { t } from "@microbeta/i18n";
import { askModal } from "../../question/message";
import { campaignPicker } from "../../tester/message";
import type { TesterDeps } from "../tester/handlers";
import { ephemeral, slashCommand, type BotCommand } from "./types";

/**
 * `/question` : ouvre la fenêtre de saisie d'une question au porteur de la campagne en cours. S'il
 * y en a plusieurs, un menu demande laquelle, et la fenêtre s'ouvre au choix. La liste des
 * campagnes est lue avant la fenêtre : une requête, bien en deçà des 3 secondes que laisse Discord.
 */
export function question(deps: Pick<TesterDeps, "ongoing">): BotCommand {
  return {
    data: slashCommand(
      t("bot.commands.question.name"),
      t("bot.commands.question.description"),
    ).toJSON(),
    async execute(interaction) {
      const campaigns = await deps.ongoing(interaction.user.id);
      const [only] = campaigns;
      if (!only) {
        await interaction.reply(ephemeral(t("bot.tester.noCampaign")));
      } else if (campaigns.length === 1) {
        await interaction.showModal(askModal(only.testerId));
      } else {
        await interaction.reply(
          ephemeral(t("bot.tester.pick.question"), [campaignPicker("question", campaigns)]),
        );
      }
    },
  };
}
