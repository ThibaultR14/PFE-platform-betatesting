import { describe, expect, it } from "vitest";
import {
  QUESTION_LIMITS,
  nextQuestionVersion,
  parseQuestionInput,
  questionChanged,
  questionUpdateError,
  type QuestionInput,
  type StoredQuestion,
} from "./questions";

describe("parseQuestionInput", () => {
  it.each(["TEXT", "RATING", "YESNO"] as const)("%s : sans choix", (type) => {
    expect(
      parseQuestionInput({
        type,
        prompt: "  Une question ?  ",
        options: ["a", "b"],
        required: "on",
      }),
    ).toEqual({
      ok: true,
      value: { type, prompt: "Une question ?", options: null, required: true },
    });
  });

  it.each(["SINGLE", "MULTI"] as const)("%s : choix nettoyés, vides ignorés", (type) => {
    expect(
      parseQuestionInput({
        type,
        prompt: "Appareil ?",
        options: [" iPhone ", "", "Android", "  "],
      }),
    ).toEqual({
      ok: true,
      value: { type, prompt: "Appareil ?", options: ["iPhone", "Android"], required: false },
    });
  });

  it.each([
    [["Seul"], "tooFewOptions"],
    [[], "tooFewOptions"],
    [
      Array.from({ length: QUESTION_LIMITS.optionsMax + 1 }, (_, i) => `Choix ${i}`),
      "tooManyOptions",
    ],
    [["Court", "x".repeat(QUESTION_LIMITS.optionMax + 1)], "optionTooLong"],
    [["Oui", "oui"], "duplicateOptions"],
  ] as const)("choix %j → %s", (options, error) => {
    expect(parseQuestionInput({ type: "SINGLE", prompt: "Q ?", options: [...options] })).toEqual({
      ok: false,
      errors: { options: error },
    });
  });

  it("accepte 2 et 25 choix", () => {
    for (const count of [QUESTION_LIMITS.optionsMin, QUESTION_LIMITS.optionsMax]) {
      const options = Array.from({ length: count }, (_, i) => `Choix ${i}`);
      expect(parseQuestionInput({ type: "MULTI", prompt: "Q ?", options }).ok).toBe(true);
    }
  });

  it("refuse un type inconnu et un énoncé vide ou trop long", () => {
    expect(parseQuestionInput({ type: "DATE", prompt: "" })).toEqual({
      ok: false,
      errors: { type: "invalidType", prompt: "required" },
    });
    expect(
      parseQuestionInput({ type: "TEXT", prompt: "x".repeat(QUESTION_LIMITS.promptMax + 1) }),
    ).toEqual({ ok: false, errors: { prompt: "tooLong" } });
  });

  it("obligatoire seulement si la case est cochée", () => {
    for (const [required, expected] of [
      ["on", true],
      ["true", true],
      [true, true],
      [null, false],
      ["", false],
      [undefined, false],
    ] as const) {
      const parsed = parseQuestionInput({ type: "TEXT", prompt: "Q ?", required });
      expect(parsed.ok && parsed.value.required).toBe(expected);
    }
  });
});

const STORED: StoredQuestion = {
  type: "SINGLE",
  prompt: "Appareil ?",
  options: ["iPhone", "Android"],
  required: true,
  version: 3,
};
const SAME: QuestionInput = {
  type: "SINGLE",
  prompt: "Appareil ?",
  options: ["iPhone", "Android"],
  required: true,
};

describe("questionChanged / nextQuestionVersion", () => {
  it("une saisie identique ne change rien", () => {
    expect(questionChanged(STORED, SAME)).toBe(false);
    expect(nextQuestionVersion(STORED, SAME, true)).toBe(3);
  });

  it.each([
    ["l'énoncé", { prompt: "Sur quel appareil ?" }],
    ["un choix", { options: ["iPhone", "Android", "Ordinateur"] }],
    ["l'ordre des choix", { options: ["Android", "iPhone"] }],
    ["le caractère obligatoire", { required: false }],
    ["le type", { type: "MULTI" as const }],
  ])("changer %s incrémente la version si le micro-test a été envoyé", (_case, change) => {
    const next = { ...SAME, ...change };
    expect(questionChanged(STORED, next)).toBe(true);
    expect(nextQuestionVersion(STORED, next, true)).toBe(4);
    expect(nextQuestionVersion(STORED, next, false)).toBe(3);
  });
});

describe("questionUpdateError", () => {
  it("verrouille le type dès qu'il y a des réponses", () => {
    expect(questionUpdateError(STORED, { ...SAME, type: "MULTI" }, 1)).toBe("typeLocked");
    expect(questionUpdateError(STORED, { ...SAME, type: "MULTI" }, 0)).toBeNull();
    expect(questionUpdateError(STORED, { ...SAME, prompt: "Autre ?" }, 5)).toBeNull();
  });
});
