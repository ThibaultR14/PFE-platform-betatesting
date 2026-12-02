import { describe, expect, it } from "vitest";
import { DEFAULT_AFTER_SIGN_IN, safeCallbackPath } from "./redirect";

describe("safeCallbackPath", () => {
  it("garde un chemin interne, avec sa query", () => {
    expect(safeCallbackPath("/app/campagnes/abc?onglet=reponses")).toBe(
      "/app/campagnes/abc?onglet=reponses",
    );
  });

  it("renvoie /app sans valeur", () => {
    expect(safeCallbackPath(undefined)).toBe(DEFAULT_AFTER_SIGN_IN);
    expect(safeCallbackPath("")).toBe(DEFAULT_AFTER_SIGN_IN);
  });

  it("prend la première valeur si le paramètre est répété", () => {
    expect(safeCallbackPath(["/app/x", "/app/y"])).toBe("/app/x");
  });

  it.each([
    "https://evil.example/app",
    "//evil.example",
    "/\\evil.example",
    "app",
    "javascript:alert(1)",
  ])("refuse %s", (value) => {
    expect(safeCallbackPath(value)).toBe(DEFAULT_AFTER_SIGN_IN);
  });
});
