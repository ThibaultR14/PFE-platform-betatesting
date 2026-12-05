import { describe, expect, it } from "vitest";
import { RHYTHM_DEFAULTS, parseRhythmInput } from "./rhythm";

const raw = (cadence: unknown, r1: unknown, r2: unknown) => ({
  cadenceHours: cadence,
  reminder1Hours: r1,
  reminder2Hours: r2,
});

describe("parseRhythmInput", () => {
  it("lit des heures entières", () => {
    expect(parseRhythmInput(raw("48", " 24 ", "72"))).toEqual({ ok: true, value: RHYTHM_DEFAULTS });
    expect(parseRhythmInput(raw("1", "1", "720"))).toMatchObject({ ok: true });
  });

  it("signale un champ vide, non entier ou hors limites", () => {
    expect(parseRhythmInput(raw("", "2.5", "721"))).toEqual({
      ok: false,
      errors: {
        cadenceHours: "required",
        reminder1Hours: "notANumber",
        reminder2Hours: "outOfRange",
      },
    });
    expect(parseRhythmInput(raw("0", null, "-3"))).toEqual({
      ok: false,
      errors: {
        cadenceHours: "outOfRange",
        reminder1Hours: "required",
        reminder2Hours: "notANumber",
      },
    });
  });

  it("exige une relance 2 après la relance 1", () => {
    expect(parseRhythmInput(raw("48", "72", "72"))).toEqual({
      ok: false,
      errors: { reminder2Hours: "notAfterReminder1" },
    });
  });
});
