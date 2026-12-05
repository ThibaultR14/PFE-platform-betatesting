import { describe, expect, it } from "vitest";
import { openJoinSession, sealJoinSession, type JoinSession } from "./join-session";

const SECRET = "un-secret-de-test-assez-long-pour-la-cle";
const SESSION: JoinSession = {
  discordUserId: "123456789",
  displayName: "Alice",
  accessToken: "jeton-discord",
  inviteCode: "ABCD2345",
};
const now = new Date("2026-12-05T12:00:00Z");

describe("session d'invitation", () => {
  it("se relit avec le même secret", async () => {
    const token = await sealJoinSession(SESSION, SECRET, now);
    expect(await openJoinSession(token, SECRET, now)).toEqual(SESSION);
  });

  it("ne laisse pas lire le jeton d'accès en clair", async () => {
    const token = await sealJoinSession(SESSION, SECRET, now);
    const decoded = token
      .split(".")
      .map((part) => Buffer.from(part, "base64url").toString("latin1"))
      .join("");
    expect(decoded).not.toContain("jeton-discord");
    expect(decoded).not.toContain("123456789");
  });

  it("refuse une session expirée, modifiée ou d'un autre secret", async () => {
    const token = await sealJoinSession(SESSION, SECRET, now);
    const later = new Date(now.getTime() + 16 * 60_000);
    expect(await openJoinSession(token, SECRET, later)).toBeNull();
    expect(await openJoinSession(`${token.slice(0, -2)}xx`, SECRET, now)).toBeNull();
    expect(await openJoinSession(token, `${SECRET}-autre`, now)).toBeNull();
    expect(await openJoinSession(undefined, SECRET, now)).toBeNull();
    expect(await openJoinSession("pas-un-jeton", SECRET, now)).toBeNull();
  });
});
