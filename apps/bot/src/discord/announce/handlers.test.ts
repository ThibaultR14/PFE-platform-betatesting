import { createPrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { MessageFlags, PermissionFlagsBits } from "discord.js";
import { describe, expect, it } from "vitest";
import { buildAnnouncement, participateContent } from "../../announce/message";
import type { ParticipateResult } from "../../announce/participate";
import { fakeJobs } from "../../fake-jobs";
import { componentMap, createComponents } from "../buttons";
import { fakeButtonInteraction, fakeSelectInteraction, type FakeGuild } from "../fake-interaction";
import { fakeTesterDeps } from "../tester/fake-deps";
import { fakeAnnounceDeps, fakeAnnouncement } from "./fake-deps";
import { announceSelect, participateButton } from "./handlers";

const admin: FakeGuild = {
  guildId: "400000000000000001",
  channelId: "500000000000000001",
  permissions: [PermissionFlagsBits.ManageGuild],
};

describe("menu de /annonce-campagne", () => {
  it("revérifie et enregistre la campagne choisie, remplace le menu, puis publie l'annonce", async () => {
    const announcement = fakeAnnouncement({ campaignId: "campaign-2" });
    const { deps, announce } = fakeAnnounceDeps({ announcement });
    const { interaction, update, followUp, reply } = fakeSelectInteraction(
      "announce",
      ["campaign-2"],
      { userId: "42", guild: admin },
    );
    await announceSelect(deps).execute(interaction, "");
    expect(announce).toHaveBeenCalledExactlyOnceWith({
      campaignId: "campaign-2",
      discordUserId: "42",
      guildId: "400000000000000001",
      channelId: "500000000000000001",
    });
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.announce.published"),
      components: [],
    });
    expect(followUp).toHaveBeenCalledExactlyOnceWith({
      ...buildAnnouncement(announcement, "https://microbeta.example"),
      allowedMentions: { parse: [] },
    });
    expect(reply).not.toHaveBeenCalled();
  });

  it("droit « Gérer le serveur » perdu entre-temps : refus, rien d'enregistré", async () => {
    const { deps, announce } = fakeAnnounceDeps();
    const { interaction, update, followUp } = fakeSelectInteraction("announce", ["campaign-1"], {
      guild: { ...admin, permissions: [] },
    });
    await announceSelect(deps).execute(interaction, "");
    expect(announce).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.announce.notAdmin"),
      components: [],
    });
    expect(followUp).not.toHaveBeenCalled();
  });

  it("campagne plus disponible (pas à lui, plus lancée) : le dit, sans rien publier", async () => {
    const { deps } = fakeAnnounceDeps({ announcement: null });
    const { interaction, update, followUp } = fakeSelectInteraction("announce", ["campaign-1"], {
      guild: admin,
    });
    await announceSelect(deps).execute(interaction, "");
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.announce.unavailable"),
      components: [],
    });
    expect(followUp).not.toHaveBeenCalled();
  });
});

describe("bouton « Participer »", () => {
  it("inscrit le membre qui clique, avec son nom affiché, et lui répond en éphémère", async () => {
    const participated: ParticipateResult = {
      status: "joined",
      campaignName: "Appli de covoiturage",
      ownerName: "Léa",
    };
    const { deps, participate } = fakeAnnounceDeps({ participated });
    const { interaction, reply, update } = fakeButtonInteraction("participate:campaign-1", {
      userId: "42",
      guild: { guildId: "400000000000000001" },
    });
    await participateButton(deps).execute(interaction, "campaign-1");
    expect(participate).toHaveBeenCalledExactlyOnceWith({
      campaignId: "campaign-1",
      discordUserId: "42",
      displayName: "Alice",
    });
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: participateContent(participated),
      flags: MessageFlags.Ephemeral,
    });
    // L'annonce reste telle quelle pour les autres membres.
    expect(update).not.toHaveBeenCalled();
  });

  it("ne demande aucun droit au membre qui clique", async () => {
    const { deps, participate } = fakeAnnounceDeps();
    const { interaction } = fakeButtonInteraction("participate:campaign-1", {
      guild: { guildId: "400000000000000001", permissions: [] },
    });
    await participateButton(deps).execute(interaction, "campaign-1");
    expect(participate).toHaveBeenCalledOnce();
  });
});

describe("createComponents", () => {
  it("n'a pas deux composants avec le même préfixe", () => {
    // Le client n'est jamais interrogé : il ne sert qu'à construire les handlers.
    const prisma = createPrismaClient("postgresql://localhost:1/inutilise");
    const dm = { send: async () => undefined };
    const components = createComponents({
      prisma,
      dm,
      jobs: fakeJobs().jobs,
      tester: fakeTesterDeps().deps,
      announce: fakeAnnounceDeps().deps,
      webUrl: null,
      testerLinkSecret: null,
    });
    expect(componentMap(components.buttons).has("participate")).toBe(true);
    expect(componentMap(components.selects).has("announce")).toBe(true);
  });
});
