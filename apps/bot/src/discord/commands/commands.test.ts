import { fr, t } from "@microbeta/i18n";
import {
  ApplicationIntegrationType,
  ComponentType,
  InteractionContextType,
  MessageFlags,
  PermissionFlagsBits,
} from "discord.js";
import { describe, expect, it } from "vitest";
import { buildAnnouncement } from "../../announce/message";
import {
  nextNowContent,
  panelHeader,
  statusChangeContent,
  testerPanel,
} from "../../tester/message";
import { fakeAnnounceDeps, fakeAnnouncement } from "../announce/fake-deps";
import { fakeInteraction, type FakeGuild } from "../fake-interaction";
import { fakeCampaign, fakeTesterDeps } from "../tester/fake-deps";
import { askModal } from "../../question/message";
import { aide } from "./aide";
import { annonce } from "./annonce";
import { commandMap, createCommands } from "./index";
import { suivant } from "./next";
import { question } from "./question";
import { testerCommand } from "./tester";

const commands = createCommands(fakeTesterDeps().deps, fakeAnnounceDeps().deps);
const testerCommands = commands.filter((c) => c.data.name !== "annonce-campagne");
const help = t("bot.help.body", { appName: t("app.name") });
const twoCampaigns = [
  fakeCampaign(),
  fakeCampaign({ testerId: "tester-2", campaignName: "Jeu mobile", status: "PAUSED" }),
];

describe("commandes", () => {
  it("ont un nom et une description tirés de l'i18n", () => {
    const fromI18n = Object.values(fr.bot.commands);
    for (const command of commands) {
      expect(fromI18n).toContainEqual({
        name: command.data.name,
        description: command.data.description,
      });
    }
  });

  it("existent toutes : /aide, /question, /suivant, /pause, /reprendre, /stop, /annonce-campagne", () => {
    expect(commands.map((c) => c.data.name)).toEqual([
      "aide",
      "question",
      "suivant",
      "pause",
      "reprendre",
      "stop",
      "annonce-campagne",
    ]);
  });

  it("respectent les limites de Discord (nom de 32 caractères, description de 100)", () => {
    for (const command of commands) {
      expect(command.data.name).toMatch(/^[a-z-]{1,32}$/);
      expect(command.data.description.length).toBeLessThanOrEqual(100);
    }
  });

  it("celles des testeurs sont utilisables sur un serveur et en message privé avec le bot", () => {
    for (const command of testerCommands) {
      expect(command.data.contexts).toEqual([
        InteractionContextType.Guild,
        InteractionContextType.BotDM,
      ]);
      expect(command.data.integration_types).toEqual([ApplicationIntegrationType.GuildInstall]);
    }
  });

  it("ont des noms uniques", () => {
    expect(commandMap(commands).size).toBe(commands.length);
  });

  it("refusent deux commandes du même nom", () => {
    const command = aide(fakeTesterDeps().deps);
    expect(() => commandMap([command, command])).toThrow("Commande déclarée deux fois : /aide");
  });
});

describe("/aide", () => {
  it("sans campagne en cours : le texte d'aide seul", async () => {
    const { deps, ongoing } = fakeTesterDeps();
    const { interaction, reply } = fakeInteraction("aide", { userId: "42" });
    await aide(deps).execute(interaction);
    expect(ongoing).toHaveBeenCalledExactlyOnceWith("42");
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: help,
      flags: MessageFlags.Ephemeral,
    });
  });

  it("une campagne en cours : l'aide, puis les boutons de base de la campagne", async () => {
    const campaign = fakeCampaign({ status: "PAUSED" });
    const { deps } = fakeTesterDeps({ campaigns: [campaign] });
    const { interaction, reply } = fakeInteraction("aide");
    await aide(deps).execute(interaction);
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: `${help}\n\n${panelHeader("Appli de covoiturage", "Léa")}`,
      flags: MessageFlags.Ephemeral,
      components: testerPanel("tester-1", "PAUSED"),
    });
  });

  it("plusieurs campagnes : un menu pour choisir laquelle", async () => {
    const { deps } = fakeTesterDeps({ campaigns: twoCampaigns });
    const { interaction, reply } = fakeInteraction("aide");
    await aide(deps).execute(interaction);
    const options = reply.mock.calls[0]?.[0];
    expect(options?.content).toBe(`${help}\n\n${t("bot.tester.pick.panel")}`);
    const menu = options?.components?.[0]?.components[0];
    expect(menu).toMatchObject({
      type: ComponentType.StringSelect,
      custom_id: "campaign:panel",
      options: [
        { label: "Appli de covoiturage", value: "tester-1", description: "En cours · Léa" },
        { label: "Jeu mobile", value: "tester-2", description: "En pause · Léa" },
      ],
    });
  });

  it("n'a plus de paramètre à remplacer dans son texte", async () => {
    const { deps } = fakeTesterDeps({ campaigns: [fakeCampaign()] });
    const { interaction, reply } = fakeInteraction("aide");
    await aide(deps).execute(interaction);
    expect(reply.mock.calls[0]?.[0].content).not.toMatch(/\{\w+\}/);
  });
});

describe("/pause, /reprendre, /stop", () => {
  const changed = {
    status: "changed",
    testerStatus: "OPTED_OUT",
    campaignName: "Appli de covoiturage",
    ownerName: "Léa",
  } as const;

  it("sans campagne en cours : le dit, sans rien changer", async () => {
    const { deps, changeStatus } = fakeTesterDeps();
    const { interaction, reply } = fakeInteraction("pause");
    await testerCommand("pause", "pause", deps).execute(interaction);
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.tester.noCampaign"),
      flags: MessageFlags.Ephemeral,
    });
    expect(changeStatus).not.toHaveBeenCalled();
  });

  it.each([
    ["pause", "pause"],
    ["reprendre", "resume"],
    ["stop", "stop"],
  ] as const)("/%s, une seule campagne : agit tout de suite", async (name, action) => {
    const { deps, changeStatus } = fakeTesterDeps({
      campaigns: [fakeCampaign()],
      result: changed,
    });
    const { interaction, reply } = fakeInteraction(name, { userId: "42" });
    await testerCommand(name, action, deps).execute(interaction);
    expect(changeStatus).toHaveBeenCalledExactlyOnceWith("tester-1", "42", action);
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: statusChangeContent(action, changed),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("/stop désinscrit sans confirmation et rappelle comment faire supprimer ses réponses", async () => {
    const { deps } = fakeTesterDeps({ campaigns: [fakeCampaign()], result: changed });
    const { interaction, reply } = fakeInteraction("stop");
    await testerCommand("stop", "stop", deps).execute(interaction);
    const content = reply.mock.calls[0]?.[0].content;
    expect(content).toContain(t("bot.tester.stopped", { campaignName: "Appli de covoiturage" }));
    expect(content).toContain(t("bot.tester.stoppedData", { ownerName: "Léa" }));
  });

  it("plusieurs campagnes : demande laquelle, sans rien changer", async () => {
    const { deps, changeStatus } = fakeTesterDeps({ campaigns: twoCampaigns });
    const { interaction, reply } = fakeInteraction("stop");
    await testerCommand("stop", "stop", deps).execute(interaction);
    expect(changeStatus).not.toHaveBeenCalled();
    const options = reply.mock.calls[0]?.[0];
    expect(options?.content).toBe(t("bot.tester.pick.stop"));
    expect(options?.components?.[0]?.components[0]).toMatchObject({
      custom_id: "campaign:stop",
    });
  });
});

describe("/question", () => {
  it("sans campagne en cours : le dit, sans ouvrir de fenêtre", async () => {
    const { deps } = fakeTesterDeps();
    const { interaction, reply, showModal } = fakeInteraction("question");
    await question(deps).execute(interaction);
    expect(showModal).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.tester.noCampaign"),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("une seule campagne : ouvre tout de suite la fenêtre de question", async () => {
    const { deps, ongoing } = fakeTesterDeps({ campaigns: [fakeCampaign()] });
    const { interaction, reply, showModal } = fakeInteraction("question", { userId: "42" });
    await question(deps).execute(interaction);
    expect(ongoing).toHaveBeenCalledExactlyOnceWith("42");
    expect(showModal).toHaveBeenCalledExactlyOnceWith(askModal("tester-1"));
    expect(reply).not.toHaveBeenCalled();
  });

  it("plusieurs campagnes : demande laquelle, la fenêtre s'ouvrira au choix", async () => {
    const { deps } = fakeTesterDeps({ campaigns: twoCampaigns });
    const { interaction, reply, showModal } = fakeInteraction("question");
    await question(deps).execute(interaction);
    expect(showModal).not.toHaveBeenCalled();
    const options = reply.mock.calls[0]?.[0];
    expect(options?.content).toBe(t("bot.tester.pick.question"));
    expect(options).toMatchObject({ flags: MessageFlags.Ephemeral });
    expect(options?.components?.[0]?.components[0]).toMatchObject({
      custom_id: "campaign:question",
    });
  });
});

describe("/suivant", () => {
  it("sans campagne en cours : le dit, sans rien envoyer", async () => {
    const { deps, nextNow } = fakeTesterDeps();
    const { interaction, reply } = fakeInteraction("suivant");
    await suivant(deps).execute(interaction);
    expect(nextNow).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.tester.noCampaign"),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("une seule campagne : envoie tout de suite le micro-test suivant", async () => {
    const { deps, nextNow } = fakeTesterDeps({ campaigns: [fakeCampaign()] });
    const { interaction, reply } = fakeInteraction("suivant", { userId: "42" });
    await suivant(deps).execute(interaction);
    expect(nextNow).toHaveBeenCalledExactlyOnceWith("tester-1", "42");
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: nextNowContent({
        status: "decided",
        outcome: { kind: "sent" },
        testerStatus: "ACTIVE",
        campaignName: "Appli de covoiturage",
        ownerName: "Léa",
      }),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("refus (micro-test en cours…) : le message de la règle", async () => {
    const next = {
      status: "decided",
      outcome: { kind: "inProgress", microTest: null, questionIndex: 0 },
      testerStatus: "ACTIVE",
      campaignName: "Appli de covoiturage",
      ownerName: "Léa",
    } as const;
    const { deps } = fakeTesterDeps({ campaigns: [fakeCampaign()], next });
    const { interaction, reply } = fakeInteraction("suivant");
    await suivant(deps).execute(interaction);
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.tester.next.inProgressUntitled"),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("plusieurs campagnes : demande laquelle, sans rien envoyer", async () => {
    const { deps, nextNow } = fakeTesterDeps({ campaigns: twoCampaigns });
    const { interaction, reply } = fakeInteraction("suivant");
    await suivant(deps).execute(interaction);
    expect(nextNow).not.toHaveBeenCalled();
    const options = reply.mock.calls[0]?.[0];
    expect(options?.content).toBe(t("bot.tester.pick.next"));
    expect(options?.components?.[0]?.components[0]).toMatchObject({
      custom_id: "campaign:next",
    });
  });
});

describe("/annonce-campagne", () => {
  const admin: FakeGuild = {
    guildId: "400000000000000001",
    channelId: "500000000000000001",
    permissions: [PermissionFlagsBits.ManageGuild],
  };
  const announceIn = (guild: FakeGuild, userId = "42") =>
    fakeInteraction("annonce-campagne", { userId, guild });

  it("n'existe que sur un serveur, réservée par défaut à ceux qui peuvent le gérer", () => {
    const { data } = annonce(fakeAnnounceDeps().deps);
    expect(data.contexts).toEqual([InteractionContextType.Guild]);
    expect(data.integration_types).toEqual([ApplicationIntegrationType.GuildInstall]);
    expect(data.default_member_permissions).toBe(PermissionFlagsBits.ManageGuild.toString());
  });

  it.each<[string, FakeGuild, string]>([
    ["en message privé", {}, t("bot.announce.notInGuild")],
    [
      "par un membre qui ne peut pas gérer le serveur",
      { ...admin, permissions: [PermissionFlagsBits.SendMessages] },
      t("bot.announce.notAdmin"),
    ],
    ["sans aucun droit connu", { ...admin, permissions: null }, t("bot.announce.notAdmin")],
    [
      "quand le bot n'est pas membre du serveur",
      { ...admin, botInGuild: false },
      t("bot.announce.botNotInGuild"),
    ],
  ])("refusée %s, sans rien lire ni publier", async (_case, guild, content) => {
    const { deps, campaigns, announce } = fakeAnnounceDeps({
      campaigns: [{ id: "campaign-1", name: "Covoit" }],
    });
    const { interaction, reply } = announceIn(guild);
    await annonce(deps).execute(interaction);
    expect(reply).toHaveBeenCalledExactlyOnceWith({ content, flags: MessageFlags.Ephemeral });
    expect(campaigns).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalled();
  });

  it("acceptée pour un administrateur (le droit Administrateur inclut les autres)", async () => {
    const { deps, announce } = fakeAnnounceDeps({
      campaigns: [{ id: "campaign-1", name: "Covoit" }],
    });
    // Le vrai `PermissionsBitField.has` répond vrai à tout pour un administrateur.
    const { interaction } = fakeInteraction("annonce-campagne", { guild: admin });
    const everything = { has: () => true };
    await annonce(deps).execute({ ...interaction, memberPermissions: everything });
    expect(announce).toHaveBeenCalledOnce();
  });

  it("sans campagne lancée à son nom : le dit, sans rien publier", async () => {
    const { deps, campaigns, announce } = fakeAnnounceDeps();
    const { interaction, reply } = announceIn(admin, "42");
    await annonce(deps).execute(interaction);
    expect(campaigns).toHaveBeenCalledExactlyOnceWith("42");
    expect(announce).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.announce.noCampaign"),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("une campagne : enregistre le serveur et le salon, puis publie l'annonce sans mention", async () => {
    const announcement = fakeAnnouncement();
    const { deps, announce } = fakeAnnounceDeps({
      campaigns: [{ id: "campaign-1", name: "Covoit" }],
      announcement,
    });
    const { interaction, reply } = announceIn(admin, "42");
    await annonce(deps).execute(interaction);
    expect(announce).toHaveBeenCalledExactlyOnceWith({
      campaignId: "campaign-1",
      discordUserId: "42",
      guildId: "400000000000000001",
      channelId: "500000000000000001",
    });
    const published = buildAnnouncement(announcement, "https://microbeta.example");
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      ...published,
      allowedMentions: { parse: [] },
    });
  });

  it("campagne plus disponible au moment d'enregistrer : le dit, sans rien publier", async () => {
    const { deps } = fakeAnnounceDeps({
      campaigns: [{ id: "campaign-1", name: "Covoit" }],
      announcement: null,
    });
    const { interaction, reply } = announceIn(admin);
    await annonce(deps).execute(interaction);
    expect(reply).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.announce.unavailable"),
      flags: MessageFlags.Ephemeral,
    });
  });

  it("plusieurs campagnes : un menu éphémère demande laquelle, sans rien enregistrer", async () => {
    const { deps, announce } = fakeAnnounceDeps({
      campaigns: [
        { id: "campaign-1", name: "Covoit" },
        { id: "campaign-2", name: "Jeu mobile" },
      ],
    });
    const { interaction, reply } = announceIn(admin);
    await annonce(deps).execute(interaction);
    expect(announce).not.toHaveBeenCalled();
    const options = reply.mock.calls[0]?.[0];
    expect(options).toMatchObject({
      content: t("bot.announce.pick"),
      flags: MessageFlags.Ephemeral,
    });
    expect(options?.components?.[0]?.components[0]).toMatchObject({
      type: ComponentType.StringSelect,
      custom_id: "announce",
      options: [
        { label: "Covoit", value: "campaign-1" },
        { label: "Jeu mobile", value: "campaign-2" },
      ],
    });
  });
});
