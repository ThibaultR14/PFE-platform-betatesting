import { t } from "@microbeta/i18n";
import { describe, expect, it } from "vitest";
import { buildFallbackEmail, type FallbackEmailInput } from "./message";

const input: FallbackEmailInput = {
  testerName: "Alice",
  campaignName: "Appli de covoiturage",
  ownerName: "Léa",
  microTest: { title: "Première impression", link: "https://pipette.app/t/jeton" },
  webUrl: "https://pipette.app",
};

describe("buildFallbackEmail", () => {
  it("dit qui écrit, pourquoi, donne le lien du micro-test et comment revenir", () => {
    const { subject, text } = buildFallbackEmail(input);

    expect(subject).toBe(t("bot.fallbackEmail.subject", { campaignName: "Appli de covoiturage" }));
    expect(text).toContain("Salut Alice,");
    expect(text).toContain("Appli de covoiturage, un projet de Léa");
    expect(text).toContain("« Première impression »");
    expect(text).toContain("https://pipette.app/t/jeton");
    expect(text).toContain("/reprendre");
    expect(text).toContain("/stop");
    expect(text).toContain("https://pipette.app/confidentialite");
  });

  it("sans micro-test à finir : seulement comment revenir sur Discord", () => {
    const { text } = buildFallbackEmail({ ...input, microTest: null });

    expect(text).not.toContain("/t/");
    expect(text).not.toContain(t("bot.fallbackEmail.microTest", { title: "Première impression" }));
    expect(text).toContain("/reprendre");
  });

  it("sans URL du site : pas de ligne confidentialité", () => {
    const { text } = buildFallbackEmail({ ...input, webUrl: null, microTest: null });
    expect(text).not.toContain("confidentialite");
  });
});
