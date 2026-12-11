import { t } from "@microbeta/i18n";
import { ButtonStyle, ComponentType } from "discord.js";
import { describe, expect, it } from "vitest";
import { fakeCampaign, fakeOverview } from "../discord/tester/fake-deps";
import { DISCORD_MESSAGE_MAX } from "../microtest/message";
import {
  campaignPicker,
  completionComponents,
  DESCRIPTION_MAX,
  discordTimestamp,
  infoContent,
  nextNowContent,
  statusChangeContent,
  stopConfirmation,
  testerPanel,
  untilContent,
  whereContent,
} from "./message";
import type { TesterStatus } from "@microbeta/db";
import type { NextNowOutcome } from "./next-now";
import type { TesterOverview } from "./overview";

const now = new Date("2026-12-07T10:00:00Z");
const CUID = "cmabcdefghijklmnopqrstuvw";

/** Les `customId` et libellés des boutons d'une liste de rangées. */
function buttons(rows: ReturnType<typeof testerPanel>) {
  return rows.flatMap((row) =>
    row.components.map((c) =>
      c.type === ComponentType.Button && "custom_id" in c
        ? { id: c.custom_id, label: c.label, style: c.style }
        : null,
    ),
  );
}

describe("discordTimestamp", () => {
  it("donne un horodatage Discord en secondes", () => {
    expect(discordTimestamp(new Date("2026-12-24T23:00:00.900Z"), "D")).toBe("<t:1798153200:D>");
    expect(discordTimestamp(new Date("2026-12-24T23:00:00Z"), "R")).toBe("<t:1798153200:R>");
  });
});

describe("testerPanel", () => {
  it("deux rangées : ℹ️ ⏰ 📊, puis ⏸, ❓ et 🛑", () => {
    const rows = testerPanel(CUID, "ACTIVE");
    expect(rows.map((row) => row.components.length)).toEqual([3, 3]);
    expect(buttons(rows)).toEqual([
      { id: `info:${CUID}`, label: t("bot.tester.button.info"), style: ButtonStyle.Secondary },
      { id: `until:${CUID}`, label: t("bot.tester.button.until"), style: ButtonStyle.Secondary },
      { id: `where:${CUID}`, label: t("bot.tester.button.where"), style: ButtonStyle.Secondary },
      { id: `pause:${CUID}`, label: t("bot.tester.button.pause"), style: ButtonStyle.Secondary },
      { id: `ask:${CUID}`, label: t("bot.tester.button.question"), style: ButtonStyle.Primary },
      { id: `stop:${CUID}`, label: t("bot.tester.button.stop"), style: ButtonStyle.Danger },
    ]);
  });

  it.each(["PAUSED", "INACTIVE", "UNREACHABLE"] as const)(
    "testeur %s : ▶️ Reprendre à la place de ⏸ Pause",
    (status) => {
      const ids = buttons(testerPanel(CUID, status)).map((b) => b?.id);
      expect(ids).toContain(`resume:${CUID}`);
      expect(ids).not.toContain(`pause:${CUID}`);
    },
  );

  it("respecte les limites de Discord (customId de 100 caractères, libellé de 80)", () => {
    for (const button of buttons(testerPanel(CUID, "ACTIVE"))) {
      expect(button?.id.length).toBeLessThanOrEqual(100);
      expect(button?.label?.length).toBeLessThanOrEqual(80);
    }
  });
});

describe("completionComponents", () => {
  it("avec le suivant à demander : ⏭️ seul sur une rangée, au-dessus du panneau", () => {
    const rows = completionComponents(CUID, "ACTIVE", true);
    expect(rows).toHaveLength(3);
    expect(buttons([rows[0]!])).toEqual([
      { id: `next:${CUID}`, label: t("bot.tester.button.next"), style: ButtonStyle.Primary },
    ]);
    expect(rows.slice(1)).toEqual(testerPanel(CUID, "ACTIVE"));
  });

  it("sinon : le panneau seul", () => {
    expect(completionComponents(CUID, "PAUSED", false)).toEqual(testerPanel(CUID, "PAUSED"));
  });
});

describe("campaignPicker", () => {
  it("un choix par campagne : nom, statut et porteur, valeur = id du testeur", () => {
    const row = campaignPicker("pause", [
      fakeCampaign(),
      fakeCampaign({ testerId: "tester-2", campaignName: "x".repeat(150), status: "PAUSED" }),
    ]);
    expect(row.components[0]).toMatchObject({
      type: ComponentType.StringSelect,
      custom_id: "campaign:pause",
      min_values: 1,
      max_values: 1,
      options: [
        { label: "Appli de covoiturage", description: "En cours · Léa", value: "tester-1" },
        { label: `${"x".repeat(99)}…`, description: "En pause · Léa", value: "tester-2" },
      ],
    });
  });
});

describe("infoContent", () => {
  it("présente le bot, la campagne, le porteur, le produit et la confidentialité", () => {
    const content = infoContent(fakeOverview(), "https://microbeta.example");
    expect(content).toContain(
      t("bot.tester.info", {
        appName: t("app.name"),
        campaignName: "Appli de covoiturage",
        ownerName: "Léa",
      }),
    );
    expect(content).toContain("> Covoiturage entre étudiants du campus.");
    expect(content).toContain("<https://covoit.example>");
    expect(content).toContain("<https://microbeta.example/confidentialite>");
  });

  it("omet les liens absents", () => {
    const overview = fakeOverview();
    const content = infoContent(
      { ...overview, campaign: { ...overview.campaign, productUrl: null } },
      null,
    );
    expect(content).not.toContain("http");
  });

  it("coupe une longue description", () => {
    const overview = fakeOverview();
    const long = "a".repeat(3_000);
    const content = infoContent(
      { ...overview, campaign: { ...overview.campaign, productDescription: long } },
      null,
    );
    expect(content).toContain(`> ${"a".repeat(DESCRIPTION_MAX - 1)}…`);
    expect(content.length).toBeLessThanOrEqual(DISCORD_MESSAGE_MAX);
  });
});

describe("untilContent", () => {
  it("date limite, micro-tests restants et rythme", () => {
    const content = untilContent(fakeOverview());
    expect(content).toBe(
      [
        t("bot.tester.until.deadline", {
          campaignName: "Appli de covoiturage",
          date: "<t:1798153200:D>",
          relative: "<t:1798153200:R>",
        }),
        t("bot.tester.until.remainingMany", { count: 2, minutes: 5 }),
        t("bot.tester.until.cadence", { delay: "2 jours" }),
      ].join("\n"),
    );
  });

  it("sans date limite, un seul micro-test restant : pas de rythme", () => {
    const overview = fakeOverview();
    const content = untilContent({
      ...overview,
      campaign: { ...overview.campaign, deadline: null },
      assignments: ["mt1", "mt2"].map((microTestId) => ({
        microTestId,
        status: "COMPLETED" as const,
        scheduledAt: now,
        currentQuestionIdx: 4,
      })),
    });
    expect(content).toBe(
      [
        t("bot.tester.until.noDeadline", { campaignName: "Appli de covoiturage" }),
        t("bot.tester.until.remainingOne", { minutes: 5 }),
      ].join("\n"),
    );
  });

  it("tout terminé", () => {
    const content = untilContent(fakeOverview({ assignments: allCompleted() }));
    expect(content).toContain(t("bot.tester.until.allDone"));
  });
});

function allCompleted(): TesterOverview["assignments"] {
  return ["mt1", "mt2", "mt3"].map((microTestId) => ({
    microTestId,
    status: "COMPLETED",
    scheduledAt: now,
    currentQuestionIdx: 4,
  }));
}

describe("whereContent", () => {
  const completedLine = (completed: number) =>
    t("bot.tester.where.completed", {
      campaignName: "Appli de covoiturage",
      completed,
      total: 3,
    });

  it("micro-tests terminés et date du prochain", () => {
    expect(whereContent(fakeOverview(), now)).toBe(
      [completedLine(1), t("bot.tester.where.next", { relative: "<t:1796810400:R>" })].join("\n"),
    );
  });

  it("micro-test en cours : son titre et la question en cours", () => {
    const overview = fakeOverview({
      assignments: [
        { microTestId: "mt1", status: "IN_PROGRESS", scheduledAt: now, currentQuestionIdx: 2 },
      ],
    });
    expect(whereContent(overview, now)).toBe(
      [
        completedLine(0),
        t("bot.tester.where.current", { title: "Micro-test 1", number: 3, count: 4 }),
      ].join("\n"),
    );
  });

  it("prochain envoi déjà dû : dans quelques instants", () => {
    const overview = fakeOverview();
    const content = whereContent(overview, new Date("2026-12-10T00:00:00Z"));
    expect(content).toContain(t("bot.tester.where.nextNow"));
  });

  it("rien de planifié : le dit", () => {
    const overview = fakeOverview();
    const content = whereContent({ ...overview, assignments: [] }, now);
    expect(content).toContain(t("bot.tester.where.noNext"));
  });

  it("testeur en pause : pas de date, mais la pause", () => {
    const content = whereContent(fakeOverview({ status: "PAUSED" }), now);
    expect(content).toContain(
      t("bot.tester.state.PAUSED", { campaignName: "Appli de covoiturage" }),
    );
    expect(content).not.toContain("<t:");
  });

  it("campagne mise en pause par le porteur", () => {
    const overview = fakeOverview();
    const content = whereContent(
      { ...overview, campaign: { ...overview.campaign, status: "PAUSED" } },
      now,
    );
    expect(content).toContain(t("bot.tester.where.campaignPaused", { ownerName: "Léa" }));
  });

  it("campagne terminée", () => {
    const overview = fakeOverview();
    const content = whereContent(
      { ...overview, campaign: { ...overview.campaign, status: "DONE" } },
      now,
    );
    expect(content).toContain(t("bot.tester.where.campaignDone"));
  });

  it("tout terminé : merci", () => {
    const content = whereContent(fakeOverview({ assignments: allCompleted() }), now);
    expect(content).toBe([completedLine(3), t("bot.tester.where.allDone")].join("\n"));
  });
});

describe("stopConfirmation", () => {
  it("demande confirmation avec un bouton rouge", () => {
    const { content, components } = stopConfirmation(CUID, "Appli de covoiturage");
    expect(content).toBe(t("bot.tester.stopConfirm", { campaignName: "Appli de covoiturage" }));
    expect(buttons(components)).toEqual([
      {
        id: `stopok:${CUID}`,
        label: t("bot.tester.button.stopConfirm"),
        style: ButtonStyle.Danger,
      },
    ]);
  });
});

describe("statusChangeContent", () => {
  const names = { campaignName: "Appli de covoiturage", ownerName: "Léa" };
  const campaignName = names.campaignName;

  it.each([
    ["pause", "PAUSED", t("bot.tester.paused", { campaignName })],
    ["resume", "ACTIVE", t("bot.tester.resumed", { campaignName })],
    [
      "stop",
      "OPTED_OUT",
      `${t("bot.tester.stopped", { campaignName })}\n${t("bot.tester.stoppedData", { ownerName: "Léa" })}`,
    ],
  ] as const)("%s fait", (action, testerStatus, expected) => {
    expect(statusChangeContent(action, { status: "changed", testerStatus, ...names })).toBe(
      expected,
    );
  });

  it.each([
    ["pause", "PAUSED", t("bot.tester.state.PAUSED", { campaignName })],
    ["resume", "ACTIVE", t("bot.tester.alreadyActive", { campaignName })],
    ["stop", "OPTED_OUT", t("bot.tester.optedOut", { campaignName })],
  ] as const)("%s déjà fait : décrit l'état actuel", (action, testerStatus, expected) => {
    expect(statusChangeContent(action, { status: "unchanged", testerStatus, ...names })).toBe(
      expected,
    );
  });

  it.each([
    ["INACTIVE", t("bot.tester.state.INACTIVE", { campaignName })],
    ["UNREACHABLE", t("bot.tester.state.UNREACHABLE", { campaignName })],
    ["INVITED", t("bot.tester.state.INVITED", { campaignName })],
    ["OPTED_OUT", t("bot.tester.optedOut", { campaignName })],
  ] as const)(
    "reprise refusée pour un testeur %s : explique pourquoi",
    (testerStatus, expected) => {
      expect(statusChangeContent("resume", { status: "notAllowed", testerStatus, ...names })).toBe(
        expected,
      );
    },
  );

  it("testeur inconnu ou autre compte", () => {
    expect(statusChangeContent("pause", { status: "unknownTester" })).toBe(t("bot.tester.unknown"));
    expect(statusChangeContent("pause", { status: "notYou" })).toBe(t("bot.tester.notYou"));
  });
});

describe("nextNowContent", () => {
  const names = { campaignName: "Appli de covoiturage", ownerName: "Léa" };
  const { campaignName } = names;
  const decided = (outcome: NextNowOutcome, testerStatus: TesterStatus = "ACTIVE") =>
    nextNowContent({ status: "decided", outcome, testerStatus, ...names });

  it("envoyé : le micro-test arrive en message privé", () => {
    expect(decided({ kind: "sent" })).toBe(t("bot.tester.next.sent", { campaignName }));
  });

  it("micro-test en cours : son titre et la question en cours", () => {
    const microTest = {
      id: "mt2",
      position: 2,
      archivedAt: null,
      title: "  Inscription  ",
      questionCount: 4,
    };
    expect(decided({ kind: "inProgress", microTest, questionIndex: 1 })).toBe(
      t("bot.tester.next.inProgress", { title: "Inscription", number: 2, count: 4 }),
    );
    expect(decided({ kind: "inProgress", microTest: null, questionIndex: 0 })).toBe(
      t("bot.tester.next.inProgressUntitled"),
    );
  });

  it.each([
    ["PAUSED", t("bot.tester.state.PAUSED", { campaignName })],
    ["INACTIVE", t("bot.tester.state.INACTIVE", { campaignName })],
    ["UNREACHABLE", t("bot.tester.state.UNREACHABLE", { campaignName })],
  ] as const)("testeur %s : explique pourquoi rien ne part", (testerStatus, expected) => {
    expect(decided({ kind: "testerState" }, testerStatus)).toBe(expected);
  });

  it("campagne en pause, terminée, tout fini, rien de prêt", () => {
    expect(decided({ kind: "campaignPaused" })).toBe(
      t("bot.tester.where.campaignPaused", { ownerName: "Léa" }),
    );
    expect(decided({ kind: "campaignOver" })).toBe(t("bot.tester.where.campaignDone"));
    expect(decided({ kind: "allDone" })).toBe(t("bot.tester.where.allDone"));
    expect(decided({ kind: "notReady" })).toBe(t("bot.tester.next.notReady", { campaignName }));
  });

  it("testeur inconnu ou autre compte", () => {
    expect(nextNowContent({ status: "unknownTester" })).toBe(t("bot.tester.unknown"));
    expect(nextNowContent({ status: "notYou" })).toBe(t("bot.tester.notYou"));
  });
});
