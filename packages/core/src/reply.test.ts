import { describe, expect, it } from "vitest";
import { REPLY_MAX, parseReplyInput } from "./reply";

describe("parseReplyInput", () => {
  it("garde le texte sans espaces autour", () => {
    expect(parseReplyInput("  Oui, le permis B suffit.  ")).toEqual({
      ok: true,
      value: "Oui, le permis B suffit.",
    });
  });

  it("refuse une réponse vide ou trop longue", () => {
    expect(parseReplyInput("   ")).toEqual({ ok: false, error: "required" });
    expect(parseReplyInput(null)).toEqual({ ok: false, error: "required" });
    expect(parseReplyInput("a".repeat(REPLY_MAX))).toMatchObject({ ok: true });
    expect(parseReplyInput("a".repeat(REPLY_MAX + 1))).toEqual({ ok: false, error: "tooLong" });
  });
});
