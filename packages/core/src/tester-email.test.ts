import { describe, expect, it } from "vitest";
import { TESTER_EMAIL_MAX, parseTesterEmail } from "./tester-email";

describe("parseTesterEmail", () => {
  it("vide, espaces ou absent : pas d'email, sans erreur", () => {
    expect(parseTesterEmail("")).toEqual({ ok: true, value: null });
    expect(parseTesterEmail("   ")).toEqual({ ok: true, value: null });
    expect(parseTesterEmail(undefined)).toEqual({ ok: true, value: null });
    expect(parseTesterEmail(null)).toEqual({ ok: true, value: null });
  });

  it("garde l'adresse telle que tapée, sans les espaces autour", () => {
    expect(parseTesterEmail("  Alice.Martin+test@Exemple.fr ")).toEqual({
      ok: true,
      value: "Alice.Martin+test@Exemple.fr",
    });
    expect(parseTesterEmail("a@b.co.uk")).toEqual({ ok: true, value: "a@b.co.uk" });
  });

  it.each([
    "alice",
    "alice@",
    "@exemple.fr",
    "alice@exemple",
    "alice@@exemple.fr",
    "alice@exe@mple.fr",
    "alice martin@exemple.fr",
    "alice@exemple.",
    "alice@.fr",
    "alice@exemple..fr",
    "alice@exemple.fr\nBcc: x@y.fr",
    "alice\u0000@exemple.fr",
  ])("refuse « %s »", (raw) => {
    expect(parseTesterEmail(raw)).toEqual({ ok: false, error: "invalid" });
  });

  it("refuse une adresse trop longue", () => {
    const domain = "@exemple.fr";
    const fits = "a".repeat(TESTER_EMAIL_MAX - domain.length) + domain;
    expect(parseTesterEmail(fits)).toEqual({ ok: true, value: fits });
    expect(parseTesterEmail(`a${fits}`)).toEqual({ ok: false, error: "tooLong" });
  });

  it("ignore ce qui n'est pas du texte (champ absent du formulaire)", () => {
    expect(parseTesterEmail(42)).toEqual({ ok: true, value: null });
  });
});
