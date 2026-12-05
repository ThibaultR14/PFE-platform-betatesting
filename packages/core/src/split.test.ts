import { describe, expect, it } from "vitest";
import {
  MICROTEST_QUESTIONS,
  canSplit,
  checkSplit,
  evenSplit,
  parseSplitGroups,
  splitGroupRange,
} from "./split";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `q${i + 1}`);

describe("checkSplit", () => {
  it("accepte une partition en groupes de 3 à 5", () => {
    expect(
      checkSplit(ids(8), [
        ["q1", "q2", "q3"],
        ["q4", "q5", "q6", "q7", "q8"],
      ]),
    ).toEqual([]);
  });

  it("accepte un ordre différent de l'original", () => {
    expect(
      checkSplit(ids(6), [
        ["q6", "q1", "q3"],
        ["q2", "q5", "q4"],
      ]),
    ).toEqual([]);
  });

  it("signale une question perdue", () => {
    expect(
      checkSplit(ids(7), [
        ["q1", "q2", "q3"],
        ["q4", "q5", "q6"],
      ]),
    ).toEqual([{ code: "missingQuestion", questionId: "q7" }]);
  });

  it("signale une question en double et une question inventée", () => {
    expect(
      checkSplit(ids(6), [
        ["q1", "q2", "q3"],
        ["q3", "q4", "q5", "q6", "q9"],
      ]),
    ).toEqual([
      { code: "duplicateQuestion", group: 2, questionId: "q3" },
      { code: "unknownQuestion", group: 2, questionId: "q9" },
    ]);
  });

  it("signale un groupe trop petit ou trop grand", () => {
    expect(
      checkSplit(ids(8), [
        ["q1", "q2"],
        ["q3", "q4", "q5", "q6", "q7", "q8"],
      ]),
    ).toEqual([
      { code: "groupSize", group: 1, size: 2 },
      { code: "groupSize", group: 2, size: 6 },
    ]);
  });

  it("refuse de découper moins de 3 questions", () => {
    expect(checkSplit(ids(2), [["q1", "q2"]])).toEqual([{ code: "tooFewQuestions", count: 2 }]);
  });
});

describe("evenSplit", () => {
  it.each([3, 4, 5, 6, 7, 10, 11, 16, 23, 40])(
    "découpe %i questions en groupes valides, sans en perdre",
    (n) => {
      const groups = evenSplit(ids(n));
      expect(checkSplit(ids(n), groups)).toEqual([]);
      expect(groups.flat()).toEqual(ids(n));
      expect(groups).toHaveLength(splitGroupRange(n).min);
    },
  );

  it("ne découpe rien sous 3 questions", () => {
    expect(evenSplit(ids(2))).toEqual([]);
    expect(canSplit(2)).toBe(false);
    expect(canSplit(MICROTEST_QUESTIONS.min)).toBe(true);
  });
});

describe("splitGroupRange", () => {
  it("donne le nombre de micro-tests possible", () => {
    expect(splitGroupRange(12)).toEqual({ min: 3, max: 4 });
    expect(splitGroupRange(5)).toEqual({ min: 1, max: 1 });
  });
});

describe("parseSplitGroups", () => {
  const group = {
    title: " Inscription ",
    instructions: "",
    estimatedMinutes: 5,
    questionIds: ["a"],
  };

  it("lit les micro-tests avec les règles de l'éditeur", () => {
    expect(parseSplitGroups([group, { ...group, instructions: null }])).toEqual([
      {
        microTest: { title: "Inscription", instructions: null, estimatedMinutes: 5 },
        questionIds: ["a"],
      },
      {
        microTest: { title: "Inscription", instructions: null, estimatedMinutes: 5 },
        questionIds: ["a"],
      },
    ]);
  });

  it.each([
    ["pas une liste", { group }],
    ["liste vide", []],
    ["titre vide", [{ ...group, title: "  " }]],
    ["durée hors limites", [{ ...group, estimatedMinutes: 45 }]],
    ["ids invalides", [{ ...group, questionIds: [1, 2, 3] }]],
  ])("refuse : %s", (_, input) => {
    expect(parseSplitGroups(input)).toBeNull();
  });
});
