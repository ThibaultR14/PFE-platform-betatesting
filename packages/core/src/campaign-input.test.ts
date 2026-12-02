import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_LIMITS,
  dateInputFromDeadline,
  deadlineFromDateInput,
  parseCampaignInput,
} from "./campaign-input";

const NOW = new Date("2026-12-02T10:00:00Z");
const VALID = {
  name: "  Appli de covoiturage  ",
  productDescription: "Une appli de covoiturage entre étudiants du même campus.",
  productUrl: "https://covoit.example",
  deadline: "2026-12-20",
  welcomeMessage: "Merci de nous aider !",
};

describe("parseCampaignInput", () => {
  it("accepte une saisie complète et la normalise", () => {
    const result = parseCampaignInput(VALID, NOW);
    expect(result).toEqual({
      ok: true,
      value: {
        name: "Appli de covoiturage",
        productDescription: VALID.productDescription,
        productUrl: "https://covoit.example",
        deadline: new Date("2026-12-20T22:59:59Z"),
        welcomeMessage: "Merci de nous aider !",
      },
    });
  });

  it("met à null les champs facultatifs vides ou absents", () => {
    const result = parseCampaignInput(
      {
        name: "Test",
        productDescription: VALID.productDescription,
        productUrl: "  ",
        welcomeMessage: "",
      },
      NOW,
    );
    expect(result).toMatchObject({
      ok: true,
      value: { productUrl: null, deadline: null, welcomeMessage: null },
    });
  });

  it("donne une erreur par champ, la plus utile d'abord", () => {
    const result = parseCampaignInput(
      {
        name: "",
        productDescription: "",
        productUrl: "covoit",
        deadline: "2026-12-01",
        welcomeMessage: "",
      },
      NOW,
    );
    expect(result).toEqual({
      ok: false,
      errors: {
        name: "required",
        productDescription: "required",
        productUrl: "invalidUrl",
        deadline: "pastDate",
      },
    });
  });

  it.each([
    ["name", "x".repeat(CAMPAIGN_LIMITS.nameMax + 1), "tooLong"],
    ["productDescription", "trop court", "tooShort"],
    ["productDescription", "x".repeat(CAMPAIGN_LIMITS.descriptionMax + 1), "tooLong"],
    ["productUrl", "ftp://covoit.example", "invalidUrl"],
    ["productUrl", "javascript:alert(1)", "invalidUrl"],
    ["productUrl", "https://localhost", "invalidUrl"],
    ["productUrl", `https://covoit.example/${"x".repeat(CAMPAIGN_LIMITS.urlMax)}`, "tooLong"],
    ["deadline", "2026-02-30", "invalidDate"],
    ["deadline", "20/12/2026", "invalidDate"],
    ["welcomeMessage", "x".repeat(CAMPAIGN_LIMITS.welcomeMessageMax + 1), "tooLong"],
  ] as const)("%s = %j → %s", (field, value, error) => {
    const result = parseCampaignInput({ ...VALID, [field]: value }, NOW);
    expect(result).toEqual({ ok: false, errors: { [field]: error } });
  });

  it("accepte une date limite aujourd'hui (fin de journée à Paris)", () => {
    expect(parseCampaignInput({ ...VALID, deadline: "2026-12-02" }, NOW).ok).toBe(true);
  });

  it("traite une valeur qui n'est pas du texte (fichier) comme vide", () => {
    const result = parseCampaignInput({ ...VALID, name: new Blob(["x"]) }, NOW);
    expect(result).toEqual({ ok: false, errors: { name: "required" } });
  });
});

describe("deadlineFromDateInput", () => {
  it("fin de journée à Paris, heure d'hiver (UTC+1)", () => {
    expect(deadlineFromDateInput("2026-12-20")).toEqual(new Date("2026-12-20T22:59:59Z"));
  });

  it("fin de journée à Paris, heure d'été (UTC+2)", () => {
    expect(deadlineFromDateInput("2026-07-14")).toEqual(new Date("2026-07-14T21:59:59Z"));
  });

  it("le jour du passage à l'heure d'été", () => {
    expect(deadlineFromDateInput("2026-03-29")).toEqual(new Date("2026-03-29T21:59:59Z"));
  });

  it("refuse une date inexistante", () => {
    expect(deadlineFromDateInput("2026-02-29")).toBeNull();
    expect(deadlineFromDateInput("2026-13-01")).toBeNull();
  });

  it("dateInputFromDeadline redonne le jour saisi", () => {
    for (const day of ["2026-12-20", "2026-07-14", "2026-03-29", "2026-10-25"]) {
      const deadline = deadlineFromDateInput(day);
      expect(deadline && dateInputFromDeadline(deadline)).toBe(day);
    }
  });
});
