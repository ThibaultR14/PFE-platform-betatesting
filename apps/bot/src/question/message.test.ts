import { REPLY_MAX, TESTER_QUESTION_MAX } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ComponentType, TextInputStyle } from "discord.js";
import { describe, expect, it } from "vitest";
import { DISCORD_MESSAGE_MAX } from "../microtest/message";
import { testerPanel } from "../tester/message";
import {
  askModal,
  askResultContent,
  buildReplyMessage,
  QUESTION_SHOWN_MAX,
  type ReplyMessageInput,
} from "./message";

const CUID = "cmabcdefghijklmnopqrstuvw";
const names = { campaignName: "Appli de covoiturage", ownerName: "Léa" };

describe("askModal", () => {
  it("fenêtre de question du testeur, dans les limites de Discord", () => {
    const modal = askModal(CUID);
    expect(modal.custom_id).toBe(`askm:${CUID}`);
    expect(modal.custom_id.length).toBeLessThanOrEqual(100);
    expect(modal.title).toBe(t("bot.question.modalTitle"));
    expect(modal.title.length).toBeLessThanOrEqual(45);
    expect(modal.components).toMatchObject([
      {
        type: ComponentType.Label,
        label: t("bot.question.modalLabel"),
        description: t("bot.question.modalDescription"),
        component: {
          type: ComponentType.TextInput,
          custom_id: "question",
          style: TextInputStyle.Paragraph,
          required: true,
          max_length: TESTER_QUESTION_MAX,
        },
      },
    ]);
    expect(t("bot.question.modalLabel").length).toBeLessThanOrEqual(45);
    expect(t("bot.question.modalDescription").length).toBeLessThanOrEqual(100);
  });
});

describe("askResultContent", () => {
  it("question transmise : à qui, et la question rappelée en citation", () => {
    const content = askResultContent({
      status: "asked",
      body: "Faut-il un vrai permis ?\nOu le code suffit ?",
      ...names,
    });
    expect(content).toBe(
      `${t("bot.question.asked", names)}\n> Faut-il un vrai permis ?\n> Ou le code suffit ?`,
    );
  });

  it("question la plus longue, sur beaucoup de lignes : tient dans un message", () => {
    const body = "a\n".repeat(TESTER_QUESTION_MAX / 2).trim();
    const content = askResultContent({ status: "asked", body, ...names });
    expect(content.length).toBeLessThanOrEqual(DISCORD_MESSAGE_MAX);
  });

  it("refus : texte vide, trop long, désinscrit, sans accord, inconnu, autre compte", () => {
    const campaignName = names.campaignName;
    expect(askResultContent({ status: "invalid", error: "required" })).toBe(
      t("bot.question.empty"),
    );
    expect(askResultContent({ status: "invalid", error: "tooLong" })).toBe(
      t("bot.question.tooLong", { max: TESTER_QUESTION_MAX }),
    );
    expect(
      askResultContent({ status: "notAllowed", testerStatus: "OPTED_OUT", campaignName }),
    ).toBe(t("bot.question.optedOut", { campaignName }));
    expect(askResultContent({ status: "notAllowed", testerStatus: "INVITED", campaignName })).toBe(
      t("bot.question.notConsented", { campaignName }),
    );
    expect(askResultContent({ status: "unknownTester" })).toBe(t("bot.tester.unknown"));
    expect(askResultContent({ status: "notYou" })).toBe(t("bot.tester.notYou"));
  });
});

describe("buildReplyMessage", () => {
  const input: ReplyMessageInput = {
    testerId: CUID,
    testerStatus: "ACTIVE",
    ...names,
    question: "Faut-il un vrai permis\npour publier un trajet ?",
    reply: "Oui, le permis B suffit.\nPas besoin d'autre chose.",
  };

  it("qui répond, la question sur une ligne, puis la réponse telle quelle", () => {
    expect(buildReplyMessage(input).content).toBe(
      [
        t("bot.question.reply", names),
        "> Faut-il un vrai permis pour publier un trajet ?",
        "",
        "Oui, le permis B suffit.\nPas besoin d'autre chose.",
      ].join("\n"),
    );
  });

  it("avec le panneau de la campagne, selon le statut du testeur", () => {
    expect(buildReplyMessage(input).components).toEqual(testerPanel(CUID, "ACTIVE"));
    expect(buildReplyMessage({ ...input, testerStatus: "PAUSED" }).components).toEqual(
      testerPanel(CUID, "PAUSED"),
    );
  });

  it("question longue : coupée à 200 caractères", () => {
    const content = buildReplyMessage({ ...input, question: "q".repeat(500) }).content;
    const quoted = content.split("\n")[1] ?? "";
    expect(quoted.length).toBe("> ".length + QUESTION_SHOWN_MAX);
    expect(quoted.endsWith("…")).toBe(true);
  });

  it("plus longues valeurs : tient dans un message, et la réponse n'est jamais coupée", () => {
    const reply = `${"r".repeat(REPLY_MAX - 1)}!`;
    const longest = {
      ...input,
      campaignName: "c".repeat(100),
      ownerName: "o".repeat(100),
      question: "q\n".repeat(TESTER_QUESTION_MAX / 2),
      reply,
    };
    const content = buildReplyMessage(longest).content;
    expect(content.length).toBeLessThanOrEqual(DISCORD_MESSAGE_MAX);
    expect(content.endsWith(`\n\n${reply}`)).toBe(true);
  });

  it("plus de place pour la question : seulement qui répond et la réponse", () => {
    const header = t("bot.question.reply", names);
    // Juste assez long pour qu'il ne reste aucune place à la question.
    const reply = "r".repeat(DISCORD_MESSAGE_MAX - header.length - "\n> \n\n".length);
    expect(buildReplyMessage({ ...input, reply }).content).toBe(`${header}\n\n${reply}`);
  });

  it("question vide : pas de citation", () => {
    expect(buildReplyMessage({ ...input, question: "  " }).content).toBe(
      `${t("bot.question.reply", names)}\n\n${input.reply}`,
    );
  });
});
