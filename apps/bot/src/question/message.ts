import { TESTER_QUESTION_MAX } from "@microbeta/core";
import type { TesterStatus } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import {
  LabelBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  type APIModalInteractionResponseCallbackData,
} from "discord.js";
import { askModalId, QUESTION_INPUT_ID } from "../discord/tester/custom-id";
import type { DmMessage } from "../messaging";
import { cut, DISCORD_MESSAGE_MAX, quote } from "../microtest/message";
import { testerPanel } from "../tester/message";
import type { AskResult } from "./ask";

/** Dans le message de réponse, la question est rappelée sur une ligne, coupée au-delà. */
export const QUESTION_SHOWN_MAX = 200;

/** Fenêtre de saisie d'une question au porteur de la campagne de ce testeur. */
export function askModal(testerId: string): APIModalInteractionResponseCallbackData {
  return new ModalBuilder()
    .setCustomId(askModalId(testerId))
    .setTitle(t("bot.question.modalTitle"))
    .addLabelComponents(
      new LabelBuilder()
        .setLabel(t("bot.question.modalLabel"))
        .setDescription(t("bot.question.modalDescription"))
        .setTextInputComponent(
          new TextInputBuilder()
            .setCustomId(QUESTION_INPUT_ID)
            .setStyle(TextInputStyle.Paragraph)
            .setRequired(true)
            .setMaxLength(TESTER_QUESTION_MAX),
        ),
    )
    .toJSON();
}

/** Réponse (éphémère) à l'envoi de la fenêtre : confirmation avec la question, ou refus. */
export function askResultContent(result: AskResult): string {
  switch (result.status) {
    case "asked": {
      const confirmation = t("bot.question.asked", {
        ownerName: result.ownerName,
        campaignName: result.campaignName,
      });
      return cut(
        `${confirmation}\n${quote(result.body, TESTER_QUESTION_MAX)}`,
        DISCORD_MESSAGE_MAX,
      );
    }
    case "invalid":
      return result.error === "required"
        ? t("bot.question.empty")
        : t("bot.question.tooLong", { max: TESTER_QUESTION_MAX });
    case "notAllowed":
      return t(
        result.testerStatus === "OPTED_OUT" ? "bot.question.optedOut" : "bot.question.notConsented",
        { campaignName: result.campaignName },
      );
    case "unknownTester":
      return t("bot.tester.unknown");
    case "notYou":
      return t("bot.tester.notYou");
  }
}

export interface ReplyMessageInput {
  testerId: string;
  testerStatus: TesterStatus;
  campaignName: string;
  ownerName: string;
  question: string;
  reply: string;
}

/**
 * Message privé de la tâche `reply` : qui répond, la question rappelée, puis la réponse du porteur,
 * jamais coupée (`REPLY_MAX` la fait tenir dans un message). La question est mise sur une ligne et
 * raccourcie pour laisser la place à la réponse. Le panneau suit, pour reposer une question.
 */
export function buildReplyMessage(input: ReplyMessageInput): DmMessage {
  const header = t("bot.question.reply", {
    ownerName: input.ownerName,
    campaignName: input.campaignName,
  });
  // Place laissée à la question : en-tête, réponse, « > » et sauts de ligne déduits.
  const room = DISCORD_MESSAGE_MAX - header.length - input.reply.length - "\n> \n\n".length;
  const question =
    room > 0 ? quote(oneLine(input.question), Math.min(QUESTION_SHOWN_MAX, room)) : null;
  const parts = question ? [header, question, "", input.reply] : [header, "", input.reply];
  return {
    content: cut(parts.join("\n"), DISCORD_MESSAGE_MAX),
    components: testerPanel(input.testerId, input.testerStatus),
  };
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}
