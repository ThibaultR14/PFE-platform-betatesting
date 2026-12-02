import { describe, expect, it } from "vitest";
import {
  INVITE_CODE_ALPHABET,
  generateInviteCode,
  isInviteCode,
  type RandomBytes,
} from "./invite-code";

/** Générateur qui rejoue une suite d'octets, puis des zéros. */
function replay(values: number[]): RandomBytes {
  let index = 0;
  return (bytes) => {
    for (let i = 0; i < bytes.length; i++) bytes[i] = values[index++] ?? 0;
    return bytes;
  };
}

describe("generateInviteCode", () => {
  it("a le format XXXX-XXXX avec l'alphabet sans caractères ambigus", () => {
    for (let i = 0; i < 1_000; i++) {
      const code = generateInviteCode();
      expect(code).toMatch(/^[2-9A-HJKMNP-TV-Z]{4}-[2-9A-HJKMNP-TV-Z]{4}$/);
      expect(isInviteCode(code)).toBe(true);
    }
  });

  it("n'utilise jamais 0, O, 1, I, L ni U", () => {
    for (const char of "0O1ILU") expect(INVITE_CODE_ALPHABET).not.toContain(char);
    expect(new Set(INVITE_CODE_ALPHABET).size).toBe(INVITE_CODE_ALPHABET.length);
  });

  it("ne produit pas de doublon sur 10 000 tirages", () => {
    const codes = new Set(Array.from({ length: 10_000 }, () => generateInviteCode()));
    expect(codes.size).toBe(10_000);
  });

  it("tire chaque symbole avec un octet, dans l'ordre", () => {
    expect(generateInviteCode(replay([0, 1, 2, 3, 28, 29, 30, 57]))).toBe("2345-YZ2X");
  });

  it("rejette les octets au-delà du dernier multiple de l'alphabet (pas de biais)", () => {
    // 30 × 8 = 240 : les octets 240 à 255 sont ignorés.
    expect(generateInviteCode(replay([240, 255, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe("2222-2222");
  });
});

describe("isInviteCode", () => {
  it.each(["k7qm-3xzp", "K7QM3XZP", "K7QM-3XZ", "K0QM-3XZP", "DEMO-COVOIT", ""])(
    "refuse %j",
    (value) => {
      expect(isInviteCode(value)).toBe(false);
    },
  );
});
