import { parseMicroTestDraft, parseQuestionInput } from "@microbeta/core";
import {
  BANK_CATEGORIES,
  MICROTEST_STARTERS,
  QUESTION_BANK,
  bankQuestion,
  t,
} from "@microbeta/i18n";
import { describe, expect, it } from "vitest";

describe("banque de questions types", () => {
  it.each(QUESTION_BANK.map((q) => [q.id, q] as const))(
    "%s respecte les règles de l'éditeur",
    (_id, q) => {
      const parsed = parseQuestionInput({ ...q, options: q.options ? [...q.options] : [] });
      expect(parsed).toEqual({
        ok: true,
        value: {
          type: q.type,
          prompt: q.prompt,
          options: q.options ? [...q.options] : null,
          required: q.required,
        },
      });
    },
  );

  it("a des identifiants uniques et des catégories connues, chacune utilisée", () => {
    expect(new Set(QUESTION_BANK.map((q) => q.id)).size).toBe(QUESTION_BANK.length);
    for (const category of BANK_CATEGORIES) {
      expect(QUESTION_BANK.some((q) => q.category === category)).toBe(true);
      expect(t(`web.questionBank.categories.${category}`)).not.toBe("");
    }
  });

  it("couvre les 5 types de question", () => {
    expect(new Set(QUESTION_BANK.map((q) => q.type))).toEqual(
      new Set(["TEXT", "RATING", "SINGLE", "MULTI", "YESNO"]),
    );
  });

  it("retrouve une question par son identifiant", () => {
    expect(bankQuestion("recommendation-nps")?.options).toHaveLength(11);
    expect(bankQuestion("inconnue")).toBeUndefined();
  });
});

describe("modèles de départ d'un micro-test", () => {
  it.each(MICROTEST_STARTERS.map((s) => [s.id, s] as const))(
    "%s : un brouillon valide, avec un nom et une description",
    (_id, starter) => {
      const parsed = parseMicroTestDraft({
        title: starter.title || "Titre",
        estimatedMinutes: "5",
        questions: starter.questions.map((q) => ({
          ...q,
          options: q.options ? [...q.options] : [],
        })),
      });
      expect(parsed.ok).toBe(true);
      expect(t(`web.microTestNew.starters.${starter.id}.name`)).not.toContain("web.");
      expect(t(`web.microTestNew.starters.${starter.id}.description`)).not.toContain("web.");
    },
  );

  it("le modèle vide n'a pas de question, les autres 3", () => {
    expect(MICROTEST_STARTERS.map((s) => s.questions.length)).toEqual([0, 3, 3, 3, 3]);
  });
});
