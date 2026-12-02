import { parseQuestionInput } from "@microbeta/core";
import { BANK_CATEGORIES, QUESTION_BANK, bankQuestion, t } from "@microbeta/i18n";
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
