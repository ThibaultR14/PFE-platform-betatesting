import { describe, expect, it } from "vitest";
import { t } from "./index";

describe("t", () => {
  it("renvoie un texte simple", () => {
    expect(t("app.name")).toBe("Pipette");
  });

  it("remplace les paramètres", () => {
    expect(t("bot.ready", { tag: "Pipette#0001" })).toBe("Bot connecté en tant que Pipette#0001");
  });

  it("laisse visible un paramètre manquant", () => {
    expect(t("bot.ready")).toBe("Bot connecté en tant que {tag}");
  });
});
