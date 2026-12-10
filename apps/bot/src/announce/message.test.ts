import { CAMPAIGN_LIMITS } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ButtonStyle, ComponentType } from "discord.js";
import { describe, expect, it } from "vitest";
import { fakeAnnouncement } from "../discord/announce/fake-deps";
import { DISCORD_MESSAGE_MAX } from "../microtest/message";
import { DESCRIPTION_MAX } from "../tester/message";
import { ANNOUNCE_URL_MAX, announcePicker, buildAnnouncement, participateContent } from "./message";
import type { ParticipateResult } from "./participate";

const WEB = "https://microbeta.example";
const names = { campaignName: "Appli de covoiturage", ownerName: "Léa" };

describe("buildAnnouncement", () => {
  it("présente le porteur, la campagne, le produit, la durée, la date limite et les liens", () => {
    const { content } = buildAnnouncement(fakeAnnouncement(), WEB);
    expect(content).toContain(
      t("bot.announce.title", { ownerName: "Léa", campaignName: "Appli de covoiturage" }),
    );
    expect(content).toContain("> Covoiturage entre étudiants du campus.");
    expect(content).toContain(t("bot.announce.durationMany", { count: 3, minutes: 5 }));
    // 2026-12-24T23:00:00Z, affiché par Discord dans le fuseau de chacun.
    expect(content).toContain(t("bot.announce.deadline", { date: "<t:1798153200:D>" }));
    expect(content).toContain("<https://covoit.example>");
    expect(content).toContain(`<${WEB}/confidentialite>`);
    expect(content.endsWith(t("bot.announce.callToAction"))).toBe(true);
  });

  it("omet les lignes sans donnée", () => {
    const { content } = buildAnnouncement(
      fakeAnnouncement({
        productUrl: null,
        deadline: null,
        duration: { count: 0, minutesPerTest: 0, totalMinutes: 0 },
      }),
      null,
    );
    expect(content).not.toContain("<");
    expect(content).not.toContain("\n\n\n");
    expect(content.split("\n\n")).toEqual([
      t("bot.announce.title", { ownerName: "Léa", campaignName: "Appli de covoiturage" }),
      "> Covoiturage entre étudiants du campus.",
      t("bot.announce.callToAction"),
    ]);
  });

  it("dit « 1 micro-test » au singulier", () => {
    const { content } = buildAnnouncement(
      fakeAnnouncement({ duration: { count: 1, minutesPerTest: 4, totalMinutes: 4 } }),
      WEB,
    );
    expect(content).toContain(t("bot.announce.durationOne", { minutes: 4 }));
  });

  it("tient dans un message Discord avec les plus longs textes permis", () => {
    const { content } = buildAnnouncement(
      fakeAnnouncement({
        campaignName: "n".repeat(CAMPAIGN_LIMITS.nameMax),
        ownerName: "o".repeat(100),
        productDescription: "d".repeat(CAMPAIGN_LIMITS.descriptionMax),
        productUrl: `https://${"u".repeat(ANNOUNCE_URL_MAX - 8)}`,
      }),
      WEB,
    );
    expect(content).toContain(`> ${"d".repeat(DESCRIPTION_MAX - 1)}…`);
    expect(content.length).toBeLessThanOrEqual(DISCORD_MESSAGE_MAX);
  });

  it("n'écrit pas un lien de produit trop long (coupé, il serait faux)", () => {
    const url = `https://${"u".repeat(ANNOUNCE_URL_MAX)}`;
    const { content } = buildAnnouncement(fakeAnnouncement({ productUrl: url }), WEB);
    expect(content).not.toContain(url);
    expect(content).toContain(`<${WEB}/confidentialite>`);
  });

  it("porte le bouton « Participer » de la campagne", () => {
    const { components } = buildAnnouncement(fakeAnnouncement({ campaignId: "c1" }), WEB);
    expect(components).toEqual([
      {
        type: ComponentType.ActionRow,
        components: [
          {
            type: ComponentType.Button,
            custom_id: "participate:c1",
            label: t("bot.announce.button"),
            style: ButtonStyle.Success,
          },
        ],
      },
    ]);
  });
});

describe("announcePicker", () => {
  it("propose chaque campagne par son nom, coupé à la limite de Discord", () => {
    const row = announcePicker([
      { id: "c1", name: "Covoit" },
      { id: "c2", name: "x".repeat(150) },
    ]);
    expect(row.components[0]).toMatchObject({
      type: ComponentType.StringSelect,
      custom_id: "announce",
      min_values: 1,
      max_values: 1,
      options: [
        { label: "Covoit", value: "c1" },
        { label: `${"x".repeat(99)}…`, value: "c2" },
      ],
    });
  });
});

describe("participateContent", () => {
  it.each<[ParticipateResult, string]>([
    [{ status: "unknownCampaign" }, t("bot.announce.unknownCampaign")],
    [{ status: "joined", ...names }, `${t("bot.announce.joined")}\n${t("bot.announce.noDm")}`],
    [
      { status: "alreadyInvited", ...names },
      `${t("bot.announce.alreadyInvited")}\n${t("bot.announce.noDm")}`,
    ],
    [
      { status: "alreadyJoined", ...names },
      t("bot.announce.alreadyJoined", { campaignName: "Appli de covoiturage" }),
    ],
    [{ status: "optedOut", ...names }, t("bot.announce.optedOut", names)],
    [
      { status: "full", ...names },
      t("bot.announce.full", { campaignName: "Appli de covoiturage" }),
    ],
    [
      { status: "closed", campaignStatus: "PAUSED", ...names },
      t("bot.announce.closed.PAUSED", names),
    ],
    [{ status: "closed", campaignStatus: "DONE", ...names }, t("bot.announce.closed.DONE", names)],
  ])("%o", (result, content) => {
    expect(participateContent(result)).toBe(content);
    expect(participateContent(result)).not.toMatch(/\{\w+\}/);
  });
});
