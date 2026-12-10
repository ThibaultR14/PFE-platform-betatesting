import { t } from "@microbeta/i18n";
import { ComponentType } from "discord.js";
import { describe, expect, it } from "vitest";
import { DISCORD_MESSAGE_MAX, type QuestionView } from "../microtest/message";
import { buildReminderMessage, type ReminderMessageData } from "./message";

const rating: QuestionView = {
  id: "q1",
  type: "RATING",
  prompt: "Est-ce facile ?",
  options: null,
  required: true,
  version: 1,
};

function data(overrides: Partial<ReminderMessageData> = {}): ReminderMessageData {
  return {
    reminderNumber: 1,
    assignmentId: "a1",
    title: "Publier un trajet",
    campaignName: "Covoit",
    step: { number: 2, total: 4 },
    question: rating,
    number: 2,
    count: 3,
    webLink: "https://microbeta.app/t/jeton",
    hoursBeforeInactive: 48,
    ...overrides,
  };
}

describe("buildReminderMessage", () => {
  it("relance 1 : la phrase de rappel, puis la question en cours avec ses boutons", () => {
    const message = buildReminderMessage(data());

    expect(
      message.content.startsWith(
        t("bot.reminder.first", {
          label: "« Publier un trajet » (2 sur 4)",
          campaignName: "Covoit",
        }),
      ),
    ).toBe(true);
    expect(message.content).toContain(t("bot.microtest.questionHeader", { number: 2, count: 3 }));
    expect(message.content).toContain("Est-ce facile ?");
    expect(message.content).toContain(t("bot.microtest.webHint"));
    // Note de 1 à 5, puis « Répondre sur le web ».
    const [answers, extra] = message.components;
    expect(answers?.components).toHaveLength(5);
    expect(extra?.components.map((c) => c.type)).toEqual([ComponentType.Button]);
  });

  it("relance 2 : annonce l'arrêt des envois, avec le délai arrondi", () => {
    const { content } = buildReminderMessage(
      data({ reminderNumber: 2, hoursBeforeInactive: 47.6 }),
    );
    expect(content).toContain(
      t("bot.reminder.second", {
        label: "« Publier un trajet » (2 sur 4)",
        campaignName: "Covoit",
        delay: t("bot.answer.delay.days", { count: 2 }),
      }),
    );
  });

  it("micro-test archivé (sans rang) : le titre seul", () => {
    const { content } = buildReminderMessage(data({ step: null }));
    expect(content).toContain("le micro-test « Publier un trajet » de **Covoit**");
  });

  it("sans lien web : ni phrase ni bouton web", () => {
    const message = buildReminderMessage(data({ webLink: null }));
    expect(message.content).not.toContain(t("bot.microtest.webHint"));
    expect(message.components).toHaveLength(1);
  });

  it("reste dans la limite d'un message Discord, titre et campagne coupés", () => {
    const long = "x".repeat(1_000);
    const message = buildReminderMessage(
      data({ title: long, campaignName: long, question: { ...rating, prompt: long } }),
    );
    expect(message.content.length).toBeLessThanOrEqual(DISCORD_MESSAGE_MAX);
    expect(message.content).toContain("…");
  });
});
