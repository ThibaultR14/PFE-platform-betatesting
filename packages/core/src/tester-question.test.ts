import { describe, expect, it } from "vitest";
import type { TesterState } from "./progress";
import { mayContact } from "./tester-status";
import { TESTER_QUESTION_MAX, mayAskOwner, parseTesterQuestion } from "./tester-question";

describe("parseTesterQuestion", () => {
  it("garde le texte sans espaces autour", () => {
    expect(parseTesterQuestion("  Faut-il un vrai permis ?  ")).toEqual({
      ok: true,
      value: "Faut-il un vrai permis ?",
    });
  });

  it("refuse une question vide ou trop longue", () => {
    expect(parseTesterQuestion(" \n ")).toEqual({ ok: false, error: "required" });
    expect(parseTesterQuestion(undefined)).toEqual({ ok: false, error: "required" });
    expect(parseTesterQuestion("a".repeat(TESTER_QUESTION_MAX))).toMatchObject({ ok: true });
    expect(parseTesterQuestion("a".repeat(TESTER_QUESTION_MAX + 1))).toEqual({
      ok: false,
      error: "tooLong",
    });
  });
});

const STATES: TesterState[] = [
  "INVITED",
  "ACTIVE",
  "PAUSED",
  "INACTIVE",
  "UNREACHABLE",
  "OPTED_OUT",
];

describe("mayAskOwner", () => {
  it("accepte une question seulement si la réponse pourra être renvoyée", () => {
    for (const status of STATES) {
      expect(mayAskOwner(status)).toBe(mayContact(status, "REPLY"));
    }
  });

  it("refuse un désinscrit et un testeur sans accord", () => {
    expect(mayAskOwner("OPTED_OUT")).toBe(false);
    expect(mayAskOwner("INVITED")).toBe(false);
  });

  it("accepte un testeur en pause, inactif ou injoignable", () => {
    expect(mayAskOwner("ACTIVE")).toBe(true);
    expect(mayAskOwner("PAUSED")).toBe(true);
    expect(mayAskOwner("INACTIVE")).toBe(true);
    expect(mayAskOwner("UNREACHABLE")).toBe(true);
  });
});
