import { describe, expect, it } from "vitest";
import { MICROTEST_DRAFT_LIMITS, parseMicroTestDraft } from "./microtest-draft";

const QUESTIONS = [
  { type: "RATING", prompt: "Facile ?", options: [], required: true },
  { type: "SINGLE", prompt: "Appareil ?", options: ["iPhone", "Android", " "], required: true },
  { type: "TEXT", prompt: "Un commentaire ?", options: [], required: false },
];

describe("parseMicroTestDraft", () => {
  it("valide le micro-test et ses questions ensemble", () => {
    const result = parseMicroTestDraft({
      title: " Inscription ",
      instructions: "Créez un compte.",
      estimatedMinutes: 5,
      questions: QUESTIONS,
    });
    expect(result).toEqual({
      ok: true,
      value: {
        microTest: { title: "Inscription", instructions: "Créez un compte.", estimatedMinutes: 5 },
        questions: [
          { type: "RATING", prompt: "Facile ?", options: null, required: true },
          // Choix vides ignorés, comme dans l'éditeur de questions.
          { type: "SINGLE", prompt: "Appareil ?", options: ["iPhone", "Android"], required: true },
          { type: "TEXT", prompt: "Un commentaire ?", options: null, required: false },
        ],
      },
    });
  });

  it("accepte un micro-test sans question (elles s'ajoutent ensuite)", () => {
    const result = parseMicroTestDraft({ title: "A", estimatedMinutes: "5", questions: [] });
    expect(result.ok).toBe(true);
  });

  it("renvoie toutes les erreurs d'un coup, question par question", () => {
    const result = parseMicroTestDraft({
      title: "",
      estimatedMinutes: "90",
      questions: [QUESTIONS[0], { type: "MULTI", prompt: "", options: ["Seul"] }, "n'importe quoi"],
    });
    expect(result).toEqual({
      ok: false,
      errors: {
        microTest: { title: "required", estimatedMinutes: "outOfRange" },
        questions: [null, { prompt: "required" }, { type: "invalidType", prompt: "required" }],
        tooManyQuestions: false,
      },
    });
  });

  it("refuse plus de questions que la limite", () => {
    const questions = Array.from(
      { length: MICROTEST_DRAFT_LIMITS.questionsMax + 1 },
      () => QUESTIONS[0],
    );
    const result = parseMicroTestDraft({ title: "A", estimatedMinutes: "5", questions });
    expect(result).toMatchObject({ ok: false, errors: { tooManyQuestions: true } });
  });
});
