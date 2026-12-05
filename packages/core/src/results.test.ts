import { describe, expect, it } from "vitest";
import type { QuestionSnapshot } from "./answers";
import {
  aggregateAnswers,
  parseQuestionSnapshot,
  resultsByVersion,
  sharePercent,
  type AnswerRecord,
} from "./results";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 5, 12, minutes));
const answers = (...values: unknown[]): AnswerRecord[] =>
  values.map((value, i) => ({ value, createdAt: at(i) }));
const snap = (
  type: QuestionSnapshot["type"],
  options: string[] | null = null,
  version = 1,
  prompt = "Question ?",
): QuestionSnapshot => ({ type, prompt, options, version });

describe("aggregateAnswers", () => {
  it("RATING : moyenne et répartition de 1 à 5, passées à part", () => {
    expect(aggregateAnswers(snap("RATING"), answers(5, 4, 4, 1, null))).toEqual({
      kind: "RATING",
      total: 5,
      skipped: 1,
      answered: 4,
      mean: 3.5,
      distribution: [
        { rating: 1, count: 1 },
        { rating: 2, count: 0 },
        { rating: 3, count: 0 },
        { rating: 4, count: 2 },
        { rating: 5, count: 1 },
      ],
    });
    expect(aggregateAnswers(snap("RATING"), answers(null))).toMatchObject({ mean: null });
  });

  it("SINGLE : un compte par choix, dans l'ordre affiché, même à zéro", () => {
    const result = aggregateAnswers(
      snap("SINGLE", ["iPhone", "Android", "Autre"]),
      answers("Android", "iPhone", "Android", null),
    );
    expect(result).toEqual({
      kind: "SINGLE",
      total: 4,
      skipped: 1,
      answered: 3,
      options: [
        { label: "iPhone", count: 1 },
        { label: "Android", count: 2 },
        { label: "Autre", count: 0 },
      ],
    });
  });

  it("MULTI : plusieurs choix par réponse, la somme dépasse le nombre de réponses", () => {
    const result = aggregateAnswers(
      snap("MULTI", ["Lent", "Confus", "Rien"]),
      answers(["Lent", "Confus"], ["Lent"], ["Rien"]),
    );
    expect(result).toMatchObject({
      kind: "MULTI",
      answered: 3,
      options: [
        { label: "Lent", count: 2 },
        { label: "Confus", count: 1 },
        { label: "Rien", count: 1 },
      ],
    });
  });

  it("SINGLE : une valeur hors des choix (donnée ancienne) n'est pas perdue", () => {
    const result = aggregateAnswers(snap("SINGLE", ["A", "B"]), answers("A", "Z"));
    expect(result.kind === "SINGLE" && result.options.map((o) => o.label)).toEqual(["A", "B", "Z"]);
  });

  it("YESNO : oui, non, passées", () => {
    expect(aggregateAnswers(snap("YESNO"), answers(true, false, true, null))).toEqual({
      kind: "YESNO",
      total: 4,
      skipped: 1,
      answered: 3,
      yes: 2,
      no: 1,
    });
  });

  it("TEXT : réponses non vides, les plus récentes d'abord", () => {
    const result = aggregateAnswers(snap("TEXT"), answers("Bien", null, "  ", " Trop lent "));
    expect(result).toEqual({
      kind: "TEXT",
      total: 4,
      skipped: 1,
      answered: 2,
      texts: [
        { text: "Trop lent", at: at(3) },
        { text: "Bien", at: at(0) },
      ],
    });
  });

  it("ignore une valeur du mauvais type au lieu de la compter", () => {
    expect(aggregateAnswers(snap("RATING"), answers(9, "5", 3))).toMatchObject({
      answered: 1,
      mean: 3,
    });
  });
});

describe("resultsByVersion", () => {
  it("distingue les versions d'une question modifiée, la plus récente d'abord", () => {
    const v1 = snap("SINGLE", ["iPhone", "Android"], 1, "Votre téléphone ?");
    const v2 = snap("SINGLE", ["iPhone", "Android", "Tablette"], 2, "Votre appareil ?");
    const results = resultsByVersion([
      { questionSnapshot: v1, value: "iPhone", createdAt: at(1) },
      { questionSnapshot: v1, value: "Android", createdAt: at(2) },
      { questionSnapshot: v2, value: "Tablette", createdAt: at(3) },
    ]);

    expect(results.map((r) => [r.snapshot.version, r.snapshot.prompt, r.result.total])).toEqual([
      [2, "Votre appareil ?", 1],
      [1, "Votre téléphone ?", 2],
    ]);
    // Chaque version garde ses propres choix : « Tablette » n'apparaît pas dans la v1.
    const [latest, first] = results;
    expect(latest?.result.kind === "SINGLE" && latest.result.options).toEqual([
      { label: "iPhone", count: 0 },
      { label: "Android", count: 0 },
      { label: "Tablette", count: 1 },
    ]);
    expect(first?.result.kind === "SINGLE" && first.result.options).toEqual([
      { label: "iPhone", count: 1 },
      { label: "Android", count: 1 },
    ]);
  });

  it("ignore les réponses dont la copie est illisible", () => {
    expect(
      resultsByVersion([
        { questionSnapshot: {}, value: 3, createdAt: at(0) },
        { questionSnapshot: snap("RATING"), value: 4, createdAt: at(1) },
      ]).map((r) => r.result.total),
    ).toEqual([1]);
  });
});

describe("parseQuestionSnapshot", () => {
  it("lit une copie valide et refuse le reste", () => {
    expect(parseQuestionSnapshot(snap("MULTI", ["a"], 3))).toEqual(snap("MULTI", ["a"], 3));
    expect(parseQuestionSnapshot({ type: "TEXT", prompt: "?", options: null, version: 1 })).toEqual(
      snap("TEXT", null, 1, "?"),
    );
    expect(parseQuestionSnapshot(null)).toBeNull();
    expect(parseQuestionSnapshot({ type: "AUTRE", prompt: "?", version: 1 })).toBeNull();
    expect(parseQuestionSnapshot({ type: "TEXT", prompt: "?", version: 0 })).toBeNull();
  });
});

describe("sharePercent", () => {
  it("arrondit au plus proche, 0 sans total", () => {
    expect(sharePercent(1, 3)).toBe(33);
    expect(sharePercent(2, 3)).toBe(67);
    expect(sharePercent(0, 0)).toBe(0);
  });
});
