import { describe, expect, it } from "vitest";
import {
  isAdminDiscordId,
  parseAdminDiscordIds,
  parseDiscordUserId,
  parseTesterIdentifier,
} from "./admin";

describe("parseAdminDiscordIds", () => {
  it("sépare par virgules, points-virgules ou espaces, et ignore les vides", () => {
    expect([...parseAdminDiscordIds(" 111, 222 ;333\n444,, ")]).toEqual([
      "111",
      "222",
      "333",
      "444",
    ]);
  });

  it("absente ou vide : personne", () => {
    expect(parseAdminDiscordIds(undefined).size).toBe(0);
    expect(parseAdminDiscordIds("  ").size).toBe(0);
  });
});

describe("isAdminDiscordId", () => {
  const admins = parseAdminDiscordIds("111,222");

  it("un id de la liste est admin", () => {
    expect(isAdminDiscordId("222", admins)).toBe(true);
  });

  it("un autre id, un id vide ou absent ne l'est pas", () => {
    expect(isAdminDiscordId("333", admins)).toBe(false);
    expect(isAdminDiscordId("", admins)).toBe(false);
    expect(isAdminDiscordId(null, admins)).toBe(false);
    expect(isAdminDiscordId(undefined, parseAdminDiscordIds(""))).toBe(false);
  });
});

describe("parseDiscordUserId", () => {
  it("accepte 17 à 20 chiffres, espaces autour ignorés", () => {
    expect(parseDiscordUserId(" 123456789012345678 ")).toBe("123456789012345678");
    expect(parseDiscordUserId("12345678901234567")).toBe("12345678901234567");
    expect(parseDiscordUserId("12345678901234567890")).toBe("12345678901234567890");
  });

  it("refuse le reste", () => {
    for (const raw of [
      "",
      "1234567890123456",
      "123456789012345678901",
      "fodje_",
      "1234 5678901234567",
      null,
      42,
    ]) {
      expect(parseDiscordUserId(raw)).toBeNull();
    }
  });
});

describe("parseTesterIdentifier", () => {
  it("reconnaît un id Discord ou un email", () => {
    expect(parseTesterIdentifier(" 123456789012345678 ")).toEqual({
      kind: "discord",
      discordUserId: "123456789012345678",
    });
    expect(parseTesterIdentifier(" alice@exemple.fr ")).toEqual({
      kind: "email",
      email: "alice@exemple.fr",
    });
  });

  it("refuse le reste", () => {
    for (const raw of ["", "  ", "alice", "1234", undefined, 42]) {
      expect(parseTesterIdentifier(raw)).toBeNull();
    }
  });
});
