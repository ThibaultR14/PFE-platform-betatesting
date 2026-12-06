import { describe, expect, it } from "vitest";
import { isAdminDiscordId, parseAdminDiscordIds } from "./admin";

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
