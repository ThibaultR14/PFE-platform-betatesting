import { describe, expect, it } from "vitest";
import {
  EMAIL_LINK_TTL_DAYS,
  parseParticipationIntent,
  participationPath,
  signParticipationLink,
  verifyParticipationLink,
} from "./participation";
import { signTesterLink, verifyTesterLink } from "./tester-link";

const secret = "s".repeat(32);
const now = new Date("2026-12-15T12:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;

describe("signParticipationLink / verifyParticipationLink", () => {
  it("retrouve le testeur, jusqu'à l'expiration", async () => {
    const token = await signParticipationLink("tester-1", secret, now);
    const at = (days: number, ms = 0) => new Date(now.getTime() + days * DAY_MS + ms);
    expect(await verifyParticipationLink(token, secret, now)).toBe("tester-1");
    expect(await verifyParticipationLink(token, secret, at(EMAIL_LINK_TTL_DAYS, -1_000))).toBe(
      "tester-1",
    );
    expect(await verifyParticipationLink(token, secret, at(EMAIL_LINK_TTL_DAYS, 1_000))).toBeNull();
  });

  it("un lien de micro-test n'ouvre pas la participation, et inversement", async () => {
    const link = await signTesterLink({ testerId: "tester-1", assignmentId: "a-1" }, secret, now);
    const participation = await signParticipationLink("tester-1", secret, now);
    expect(await verifyParticipationLink(link, secret, now)).toBeNull();
    expect(await verifyTesterLink(participation, secret, now)).toBeNull();
  });

  it("refuse un autre secret et n'importe quelle chaîne", async () => {
    const token = await signParticipationLink("tester-1", "t".repeat(32), now);
    expect(await verifyParticipationLink(token, secret, now)).toBeNull();
    expect(await verifyParticipationLink("pas-un-jeton", secret, now)).toBeNull();
  });

  it("rejette un secret trop court", async () => {
    await expect(signParticipationLink("tester-1", "court", now)).rejects.toThrow(
      "TESTER_LINK_SECRET",
    );
  });
});

describe("participationPath", () => {
  it("ajoute l'intention en paramètre", () => {
    expect(participationPath("abc")).toBe("/participation/abc");
    expect(participationPath("abc", "pause")).toBe("/participation/abc?action=pause");
  });
});

describe("parseParticipationIntent", () => {
  it("ne garde que les intentions connues", () => {
    expect(parseParticipationIntent("stop")).toBe("stop");
    expect(parseParticipationIntent("supprimer")).toBeNull();
    expect(parseParticipationIntent(["stop"])).toBeNull();
    expect(parseParticipationIntent(undefined)).toBeNull();
  });
});
