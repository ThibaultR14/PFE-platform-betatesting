import { describe, expect, it } from "vitest";
import { MICROTEST_LIMITS, parseMicroTestInput, removalMode, reorderedPositions } from "./corpus";

describe("parseMicroTestInput", () => {
  it("accepte et normalise une saisie", () => {
    expect(
      parseMicroTestInput({
        title: "  Première impression  ",
        instructions: "  Ouvrez l'appli.  ",
        estimatedMinutes: " 6 ",
      }),
    ).toEqual({
      ok: true,
      value: { title: "Première impression", instructions: "Ouvrez l'appli.", estimatedMinutes: 6 },
    });
  });

  it("met les consignes vides à null", () => {
    expect(
      parseMicroTestInput({ title: "T", instructions: "", estimatedMinutes: "5" }),
    ).toMatchObject({ ok: true, value: { instructions: null } });
  });

  it("donne une erreur par champ", () => {
    expect(parseMicroTestInput({ title: "", instructions: "", estimatedMinutes: "" })).toEqual({
      ok: false,
      errors: { title: "required", estimatedMinutes: "required" },
    });
  });

  it.each([
    ["title", "x".repeat(MICROTEST_LIMITS.titleMax + 1), "tooLong"],
    ["instructions", "x".repeat(MICROTEST_LIMITS.instructionsMax + 1), "tooLong"],
    ["estimatedMinutes", "cinq", "notANumber"],
    ["estimatedMinutes", "2.5", "notANumber"],
    ["estimatedMinutes", "-3", "notANumber"],
    ["estimatedMinutes", "0", "outOfRange"],
    ["estimatedMinutes", String(MICROTEST_LIMITS.minutesMax + 1), "outOfRange"],
  ] as const)("%s = %j → %s", (field, value, error) => {
    const valid = { title: "T", instructions: "", estimatedMinutes: "5" };
    expect(parseMicroTestInput({ ...valid, [field]: value })).toEqual({
      ok: false,
      errors: { [field]: error },
    });
  });

  it("accepte les bornes de durée", () => {
    for (const minutes of [MICROTEST_LIMITS.minutesMin, MICROTEST_LIMITS.minutesMax]) {
      expect(parseMicroTestInput({ title: "T", estimatedMinutes: String(minutes) }).ok).toBe(true);
    }
  });
});

describe("reorderedPositions", () => {
  it("numérote dans l'ordre demandé", () => {
    expect(reorderedPositions(["a", "b", "c"], ["c", "a", "b"])).toEqual([
      { id: "c", position: 0 },
      { id: "a", position: 1 },
      { id: "b", position: 2 },
    ]);
  });

  it.each([
    ["un id manque", ["a", "b"]],
    ["un id inconnu", ["a", "b", "x"]],
    ["un doublon", ["a", "a", "b"]],
    ["un id en trop", ["a", "b", "c", "d"]],
  ])("refuse quand %s", (_case, requested) => {
    expect(reorderedPositions(["a", "b", "c"], requested)).toBeNull();
  });

  it("accepte une liste vide pour un corpus vide", () => {
    expect(reorderedPositions([], [])).toEqual([]);
  });
});

describe("removalMode", () => {
  it("efface un micro-test jamais attribué, archive sinon", () => {
    expect(removalMode(0)).toBe("delete");
    expect(removalMode(1)).toBe("archive");
    expect(removalMode(40)).toBe("archive");
  });
});
