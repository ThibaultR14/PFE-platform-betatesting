import { describe, expect, it } from "vitest";
import {
  CONFIRMATION_INTERVAL_MINUTES,
  CONFIRMATION_MAX,
  TESTER_NAME_MAX,
  mayResendConfirmation,
  parseEmailSignup,
} from "./email-signup";

describe("parseEmailSignup", () => {
  it("nettoie le nom et met l'adresse en minuscules", () => {
    expect(parseEmailSignup({ name: "  Alice \n Martin ", email: " Alice@Exemple.FR " })).toEqual({
      ok: true,
      value: { displayName: "Alice Martin", email: "alice@exemple.fr" },
    });
  });

  it("les deux champs sont obligatoires", () => {
    expect(parseEmailSignup({ name: " ", email: "" })).toEqual({
      ok: false,
      errors: { name: "required", email: "required" },
    });
    expect(parseEmailSignup({ name: undefined, email: undefined })).toEqual({
      ok: false,
      errors: { name: "required", email: "required" },
    });
  });

  it("une erreur à la fois par champ, sur le bon champ", () => {
    expect(parseEmailSignup({ name: "Alice", email: "alice@exemple" })).toEqual({
      ok: false,
      errors: { email: "invalid" },
    });
    expect(
      parseEmailSignup({ name: "a".repeat(TESTER_NAME_MAX + 1), email: "a@exemple.fr" }),
    ).toEqual({ ok: false, errors: { name: "tooLong" } });
  });
});

describe("mayResendConfirmation", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

  it("le premier mail part toujours", () => {
    expect(mayResendConfirmation([], now)).toBe(true);
  });

  it("attend l'intervalle depuis le dernier, quel que soit l'ordre reçu", () => {
    expect(mayResendConfirmation([minutesAgo(CONFIRMATION_INTERVAL_MINUTES - 1)], now)).toBe(false);
    expect(mayResendConfirmation([minutesAgo(CONFIRMATION_INTERVAL_MINUTES)], now)).toBe(true);
    expect(mayResendConfirmation([minutesAgo(1), minutesAgo(60)], now)).toBe(false);
  });

  it("s'arrête au maximum", () => {
    const sent = Array.from({ length: CONFIRMATION_MAX }, (_, i) => minutesAgo(1_000 + i));
    expect(mayResendConfirmation(sent, now)).toBe(false);
  });
});
