import { t } from "@microbeta/i18n";
import { describe, expect, it } from "vitest";
import type { AskResult } from "../../question/ask";
import { askModal, askResultContent } from "../../question/message";
import {
  infoContent,
  nextNowContent,
  panelHeader,
  statusChangeContent,
  stopConfirmation,
  testerPanel,
  untilContent,
  whereContent,
} from "../../tester/message";
import type { NextNowResult } from "../../tester/next-now";
import type { ChangeStatusResult } from "../../tester/status";
import { componentMap } from "../buttons";
import { ephemeral } from "../commands/types";
import {
  fakeButtonInteraction,
  fakeFormInteraction,
  fakeModalInteraction,
  fakeSelectInteraction,
} from "../fake-interaction";
import { FAKE_TESTER_DISCORD_ID, fakeOverview, fakeTesterDeps } from "./fake-deps";
import { testerComponents, type TesterDeps } from "./handlers";

const now = new Date("2026-12-07T10:00:00Z");
const names = { campaignName: "Appli de covoiturage", ownerName: "Léa" };

function button(prefix: string, deps: TesterDeps) {
  const handler = componentMap(testerComponents(deps).buttons).get(prefix);
  if (!handler) throw new Error(`Pas de bouton ${prefix}`);
  return handler;
}

function form(deps: TesterDeps) {
  const handler = componentMap(testerComponents(deps).forms).get("askm");
  if (!handler) throw new Error("Pas de fenêtre askm");
  return handler;
}

function select(deps: TesterDeps) {
  const handler = componentMap(testerComponents(deps).selects).get("campaign");
  if (!handler) throw new Error("Pas de menu campaign");
  return handler;
}

describe("boutons d'information ℹ️ ⏰ 📊", () => {
  it.each([
    ["info", infoContent(fakeOverview(), "https://microbeta.example")],
    ["until", untilContent(fakeOverview())],
    ["where", whereContent(fakeOverview(), now)],
  ])("%s : réponse éphémère avec les données lues en BDD", async (prefix, expected) => {
    const { deps, overview } = fakeTesterDeps();
    const { interaction, reply, update } = fakeButtonInteraction(`${prefix}:tester-1`);
    await button(prefix, deps).execute(interaction, "tester-1");
    expect(overview).toHaveBeenCalledExactlyOnceWith("tester-1");
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(expected));
    expect(update).not.toHaveBeenCalled();
  });

  it("autre compte Discord : refus", async () => {
    const { deps } = fakeTesterDeps();
    const { interaction, reply } = fakeButtonInteraction("where:tester-1", { userId: "999" });
    await button("where", deps).execute(interaction, "tester-1");
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(t("bot.tester.notYou")));
  });

  it("testeur supprimé : le dit", async () => {
    const { deps } = fakeTesterDeps({ overview: null });
    const { interaction, reply } = fakeButtonInteraction("info:tester-1");
    await button("info", deps).execute(interaction, "tester-1");
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(t("bot.tester.unknown")));
  });

  it("testeur désinscrit : rappelle qu'il a quitté la campagne", async () => {
    const { deps } = fakeTesterDeps({ overview: fakeOverview({ status: "OPTED_OUT" }) });
    const { interaction, reply } = fakeButtonInteraction("until:tester-1");
    await button("until", deps).execute(interaction, "tester-1");
    expect(reply).toHaveBeenCalledExactlyOnceWith(
      ephemeral(t("bot.tester.optedOut", { campaignName: "Appli de covoiturage" })),
    );
  });
});

describe("⏸ Pause et ▶️ Reprendre", () => {
  it.each([
    ["pause", "pause", "PAUSED"],
    ["resume", "resume", "ACTIVE"],
  ] as const)(
    "%s : le panneau bascule, puis une confirmation éphémère",
    async (prefix, action, to) => {
      const result: ChangeStatusResult = { status: "changed", testerStatus: to, ...names };
      const { deps, changeStatus } = fakeTesterDeps({ result });
      const { interaction, update, followUp, reply } = fakeButtonInteraction(`${prefix}:tester-1`, {
        userId: "42",
        messageContent: "Message d'accueil",
      });

      await button(prefix, deps).execute(interaction, "tester-1");

      expect(changeStatus).toHaveBeenCalledExactlyOnceWith("tester-1", "42", action);
      expect(update).toHaveBeenCalledExactlyOnceWith({
        content: "Message d'accueil",
        components: testerPanel("tester-1", to),
      });
      expect(followUp).toHaveBeenCalledExactlyOnceWith(
        ephemeral(statusChangeContent(action, result)),
      );
      expect(reply).not.toHaveBeenCalled();
    },
  );

  it("déjà en pause (ancien panneau) : le panneau se corrige et le dit", async () => {
    const result: ChangeStatusResult = { status: "unchanged", testerStatus: "PAUSED", ...names };
    const { deps } = fakeTesterDeps({ result });
    const { interaction, update, followUp } = fakeButtonInteraction("pause:tester-1");
    await button("pause", deps).execute(interaction, "tester-1");
    expect(update.mock.calls[0]?.[0].components).toEqual(testerPanel("tester-1", "PAUSED"));
    expect(followUp).toHaveBeenCalledExactlyOnceWith(
      ephemeral(t("bot.tester.state.PAUSED", { campaignName: "Appli de covoiturage" })),
    );
  });

  it.each(["INACTIVE", "OPTED_OUT"] as const)(
    "testeur %s : réponse éphémère, le panneau ne change pas",
    async (testerStatus) => {
      const result: ChangeStatusResult = { status: "notAllowed", testerStatus, ...names };
      const { deps } = fakeTesterDeps({ result });
      const { interaction, update, reply } = fakeButtonInteraction("resume:tester-1");
      await button("resume", deps).execute(interaction, "tester-1");
      expect(update).not.toHaveBeenCalled();
      expect(reply).toHaveBeenCalledExactlyOnceWith(
        ephemeral(statusChangeContent("resume", result)),
      );
    },
  );

  it("autre compte Discord : refus", async () => {
    const { deps } = fakeTesterDeps({ result: { status: "notYou" } });
    const { interaction, update, reply } = fakeButtonInteraction("pause:tester-1");
    await button("pause", deps).execute(interaction, "tester-1");
    expect(update).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(t("bot.tester.notYou")));
  });
});

describe("⏭️ Micro-test suivant", () => {
  const sent = {
    status: "decided",
    outcome: { kind: "sent" },
    testerStatus: "ACTIVE",
    ...names,
  } as const;

  it("envoyé : le bouton disparaît (le panneau reste), puis une confirmation éphémère", async () => {
    const { deps, nextNow } = fakeTesterDeps({ next: sent });
    const { interaction, update, followUp, reply } = fakeButtonInteraction("next:tester-1", {
      userId: "42",
      messageContent: "🎉 Micro-test terminé, merci !",
    });
    await button("next", deps).execute(interaction, "tester-1");
    expect(nextNow).toHaveBeenCalledExactlyOnceWith("tester-1", "42");
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: "🎉 Micro-test terminé, merci !",
      components: testerPanel("tester-1", "ACTIVE"),
    });
    expect(followUp).toHaveBeenCalledExactlyOnceWith(ephemeral(nextNowContent(sent)));
    expect(reply).not.toHaveBeenCalled();
  });

  it("refusé (micro-test en cours) : réponse éphémère, le message ne change pas", async () => {
    const next: NextNowResult = {
      ...sent,
      outcome: { kind: "inProgress", microTest: null, questionIndex: 0 },
    };
    const { deps } = fakeTesterDeps({ next });
    const { interaction, update, reply } = fakeButtonInteraction("next:tester-1");
    await button("next", deps).execute(interaction, "tester-1");
    expect(update).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledExactlyOnceWith(
      ephemeral(t("bot.tester.next.inProgressUntitled")),
    );
  });

  it("autre compte Discord : refusé", async () => {
    const { deps } = fakeTesterDeps({ next: { status: "notYou" } });
    const { interaction, reply } = fakeButtonInteraction("next:tester-1");
    await button("next", deps).execute(interaction, "tester-1");
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(t("bot.tester.notYou")));
  });
});

describe("🛑 Stop", () => {
  it("demande confirmation, sans rien changer", async () => {
    const { deps, changeStatus } = fakeTesterDeps();
    const { interaction, reply } = fakeButtonInteraction("stop:tester-1");
    await button("stop", deps).execute(interaction, "tester-1");
    const { content, components } = stopConfirmation("tester-1", "Appli de covoiturage");
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(content, components));
    expect(changeStatus).not.toHaveBeenCalled();
  });

  it("autre compte Discord : pas de confirmation", async () => {
    const { deps } = fakeTesterDeps();
    const { interaction, reply } = fakeButtonInteraction("stop:tester-1", { userId: "999" });
    await button("stop", deps).execute(interaction, "tester-1");
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(t("bot.tester.notYou")));
  });

  it("confirmé : désinscrit, et la confirmation devient le résultat", async () => {
    const result: ChangeStatusResult = { status: "changed", testerStatus: "OPTED_OUT", ...names };
    const { deps, changeStatus } = fakeTesterDeps({ result });
    const { interaction, update } = fakeButtonInteraction("stopok:tester-1", {
      userId: FAKE_TESTER_DISCORD_ID,
    });
    await button("stopok", deps).execute(interaction, "tester-1");
    expect(changeStatus).toHaveBeenCalledExactlyOnceWith(
      "tester-1",
      FAKE_TESTER_DISCORD_ID,
      "stop",
    );
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: statusChangeContent("stop", result),
      components: [],
    });
  });

  it("confirmé deux fois : le second clic dit que c'est déjà fait", async () => {
    const result: ChangeStatusResult = {
      status: "unchanged",
      testerStatus: "OPTED_OUT",
      ...names,
    };
    const { deps } = fakeTesterDeps({ result });
    const { interaction, update } = fakeButtonInteraction("stopok:tester-1");
    await button("stopok", deps).execute(interaction, "tester-1");
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: t("bot.tester.optedOut", { campaignName: "Appli de covoiturage" }),
      components: [],
    });
  });
});

describe("menu de choix de la campagne", () => {
  it("panel : le message du menu devient le panneau de la campagne choisie", async () => {
    const { deps, overview } = fakeTesterDeps({ overview: fakeOverview({ status: "PAUSED" }) });
    const { interaction, update } = fakeSelectInteraction("campaign:panel", ["tester-1"]);
    await select(deps).execute(interaction, "panel");
    expect(overview).toHaveBeenCalledExactlyOnceWith("tester-1");
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: panelHeader("Appli de covoiturage", "Léa"),
      components: testerPanel("tester-1", "PAUSED"),
    });
  });

  it.each(["pause", "resume", "stop"] as const)(
    "%s : agit sur la campagne choisie et affiche le résultat",
    async (action) => {
      const result: ChangeStatusResult = { status: "changed", testerStatus: "PAUSED", ...names };
      const { deps, changeStatus } = fakeTesterDeps({ result });
      const { interaction, update } = fakeSelectInteraction(`campaign:${action}`, ["tester-2"], {
        userId: "42",
      });
      await select(deps).execute(interaction, action);
      expect(changeStatus).toHaveBeenCalledExactlyOnceWith("tester-2", "42", action);
      expect(update).toHaveBeenCalledExactlyOnceWith({
        content: statusChangeContent(action, result),
        components: [],
      });
    },
  );

  it("question : ouvre la fenêtre de question de la campagne choisie", async () => {
    const { deps, changeStatus, overview, ask } = fakeTesterDeps();
    const { interaction, showModal, update, reply } = fakeSelectInteraction("campaign:question", [
      "tester-2",
    ]);
    await select(deps).execute(interaction, "question");
    expect(showModal).toHaveBeenCalledExactlyOnceWith(askModal("tester-2"));
    expect(update).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
    expect(changeStatus).not.toHaveBeenCalled();
    expect(overview).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it("next : envoie le micro-test suivant de la campagne choisie et affiche le résultat", async () => {
    const { deps, nextNow, changeStatus } = fakeTesterDeps();
    const { interaction, update } = fakeSelectInteraction("campaign:next", ["tester-2"], {
      userId: "42",
    });
    await select(deps).execute(interaction, "next");
    expect(nextNow).toHaveBeenCalledExactlyOnceWith("tester-2", "42");
    expect(changeStatus).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledExactlyOnceWith({
      content: nextNowContent({
        status: "decided",
        outcome: { kind: "sent" },
        testerStatus: "ACTIVE",
        ...names,
      }),
      components: [],
    });
  });

  it("action inconnue (ancien message) : rien ne change", async () => {
    const { deps, changeStatus } = fakeTesterDeps();
    const { interaction, reply } = fakeSelectInteraction("campaign:finish", ["tester-1"]);
    await select(deps).execute(interaction, "finish");
    expect(changeStatus).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(t("bot.errors.unknownButton")));
  });
});

describe("❓ Question au porteur", () => {
  it("❓ ouvre la fenêtre de saisie du testeur, sans lire la BDD", async () => {
    const { deps, overview, ask } = fakeTesterDeps();
    const { interaction, showModal, reply } = fakeButtonInteraction("ask:tester-1");
    await button("ask", deps).execute(interaction, "tester-1");
    expect(showModal).toHaveBeenCalledExactlyOnceWith(askModal("tester-1"));
    expect(reply).not.toHaveBeenCalled();
    expect(overview).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
  });

  it("❓ sans testeur dans le customId : bouton plus valable", async () => {
    const { interaction, showModal, reply } = fakeButtonInteraction("ask");
    await button("ask", fakeTesterDeps().deps).execute(interaction, "");
    expect(showModal).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(t("bot.errors.unknownButton")));
  });

  it("fenêtre envoyée depuis /question : enregistre la question et confirme en éphémère", async () => {
    const { deps, ask } = fakeTesterDeps();
    const { interaction, reply } = fakeFormInteraction(
      "askm:tester-1",
      { question: "  Faut-il un vrai permis ?  " },
      { userId: "42" },
    );
    await form(deps).execute(interaction, "tester-1");
    expect(ask).toHaveBeenCalledExactlyOnceWith("tester-1", "42", "  Faut-il un vrai permis ?  ");
    expect(reply).toHaveBeenCalledExactlyOnceWith(
      ephemeral(askResultContent({ status: "asked", body: "Faut-il un vrai permis ?", ...names })),
    );
  });

  it("fenêtre envoyée depuis ❓ : le panneau n'est pas modifié", async () => {
    const { deps } = fakeTesterDeps();
    const { interaction, reply, update } = fakeModalInteraction("askm:tester-1", {
      question: "Où trouver l'appli ?",
    });
    await form(deps).execute(interaction, "tester-1");
    expect(update).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledOnce();
  });

  it.each<AskResult>([
    { status: "invalid", error: "required" },
    { status: "notAllowed", testerStatus: "OPTED_OUT", campaignName: "Appli de covoiturage" },
    { status: "unknownTester" },
    { status: "notYou" },
  ])("refus ($status) : le dit en éphémère", async (asked) => {
    const { deps } = fakeTesterDeps({ asked });
    const { interaction, reply } = fakeFormInteraction("askm:tester-1", { question: "?" });
    await form(deps).execute(interaction, "tester-1");
    expect(reply).toHaveBeenCalledExactlyOnceWith(ephemeral(askResultContent(asked)));
  });
});

describe("testerComponents", () => {
  it("préfixes distincts de ceux des réponses et de l'accord", () => {
    const { buttons, selects, forms } = testerComponents(fakeTesterDeps().deps);
    const taken = ["consent", "ans", "skip", "text", "pick", "textm"];
    for (const { prefix } of [...buttons, ...selects, ...forms]) {
      expect(taken).not.toContain(prefix);
    }
  });
});
