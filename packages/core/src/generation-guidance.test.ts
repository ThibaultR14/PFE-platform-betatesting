import { describe, expect, it } from "vitest";
import { DEFAULT_GUIDANCE, GUIDANCE_LIMITS, parseGenerationGuidance } from "./generation-guidance";

describe("parseGenerationGuidance", () => {
  it("sans réglage : les valeurs par défaut", () => {
    expect(parseGenerationGuidance({})).toEqual({ ok: true, value: DEFAULT_GUIDANCE });
    expect(DEFAULT_GUIDANCE).toMatchObject({ microTestCount: null, minutes: 5, tone: "tu" });
    expect(DEFAULT_GUIDANCE.questionTypes).toHaveLength(5);
  });

  it("lit chaque réglage d'un formulaire", () => {
    const result = parseGenerationGuidance({
      notes: "  Concentrez-vous sur la réservation.  ",
      microTestCount: "4",
      minutes: "8",
      questionTypes: ["YESNO", "RATING", "INCONNU"],
      tone: "vous",
    });
    expect(result).toEqual({
      ok: true,
      value: {
        notes: "Concentrez-vous sur la réservation.",
        microTestCount: 4,
        minutes: 8,
        // Dans l'ordre de QUESTION_KINDS, types inconnus ignorés.
        questionTypes: ["RATING", "YESNO"],
        tone: "vous",
      },
    });
  });

  it("« auto » et les champs vides gardent la valeur par défaut", () => {
    const result = parseGenerationGuidance({ notes: "   ", microTestCount: "auto", minutes: "" });
    expect(result).toEqual({ ok: true, value: DEFAULT_GUIDANCE });
  });

  it("refuse les valeurs hors bornes ou invalides, champ par champ", () => {
    const result = parseGenerationGuidance({
      notes: "x".repeat(GUIDANCE_LIMITS.notesMax + 1),
      microTestCount: "7",
      minutes: "cinq",
      questionTypes: [],
      tone: "il",
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        notes: "tooLong",
        microTestCount: "outOfRange",
        minutes: "notANumber",
        questionTypes: "noType",
        tone: "invalid",
      },
    });
  });

  it("bornes incluses", () => {
    const low = parseGenerationGuidance({ microTestCount: "2", minutes: "3" });
    const high = parseGenerationGuidance({ microTestCount: "6", minutes: "15" });
    expect(low.ok && high.ok).toBe(true);
    expect(parseGenerationGuidance({ minutes: "2" })).toMatchObject({
      ok: false,
      errors: { minutes: "outOfRange" },
    });
  });
});
