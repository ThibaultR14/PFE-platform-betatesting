import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_ACTIONS,
  CAMPAIGN_STATUSES,
  availableCampaignActions,
  isCampaignAction,
  isCampaignEditable,
  launchErrors,
  nextCampaignStatus,
  type CampaignAction,
  type CampaignStatus,
} from "./campaign-status";

describe("nextCampaignStatus", () => {
  const allowed: [CampaignStatus, CampaignAction, CampaignStatus][] = [
    ["DRAFT", "launch", "ACTIVE"],
    ["ACTIVE", "pause", "PAUSED"],
    ["PAUSED", "resume", "ACTIVE"],
    ["ACTIVE", "finish", "DONE"],
    ["PAUSED", "finish", "DONE"],
  ];

  it.each(allowed)("autorise %s --%s--> %s", (from, action, to) => {
    expect(nextCampaignStatus(from, action)).toBe(to);
  });

  // Toutes les autres combinaisons sont interdites.
  const forbidden = CAMPAIGN_STATUSES.flatMap((from) =>
    CAMPAIGN_ACTIONS.filter((action) => !allowed.some(([f, a]) => f === from && a === action)).map(
      (action) => [from, action] as const,
    ),
  );

  it.each(forbidden)("interdit %s --%s", (from, action) => {
    expect(nextCampaignStatus(from, action)).toBeNull();
  });

  it("couvre les 16 combinaisons, dont 11 interdites (DONE est définitif)", () => {
    expect(forbidden).toHaveLength(11);
    expect(availableCampaignActions("DONE")).toEqual([]);
  });

  it("propose les actions permises", () => {
    expect(availableCampaignActions("DRAFT")).toEqual(["launch"]);
    expect(availableCampaignActions("ACTIVE")).toEqual(["pause", "finish"]);
    expect(availableCampaignActions("PAUSED")).toEqual(["resume", "finish"]);
  });

  it("reconnaît les actions et les statuts modifiables", () => {
    expect(isCampaignAction("launch")).toBe(true);
    expect(isCampaignAction("delete")).toBe(false);
    expect(isCampaignAction(1)).toBe(false);
    expect(isCampaignEditable("PAUSED")).toBe(true);
    expect(isCampaignEditable("DONE")).toBe(false);
  });
});

describe("launchErrors", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  const q = (prompt: string, archivedAt: Date | null = null) => ({ prompt, archivedAt });
  const mt = (
    title: string,
    questions: ReturnType<typeof q>[],
    archivedAt: Date | null = null,
  ) => ({
    title,
    archivedAt,
    questions,
  });

  it("accepte un corpus complet sans date limite", () => {
    expect(launchErrors({ deadline: null, microTests: [mt("A", [q("Ça va ?")])] }, now)).toEqual(
      [],
    );
  });

  it("refuse un corpus sans micro-test actif", () => {
    const archived = mt("Vieux", [q("?")], now);
    expect(launchErrors({ deadline: null, microTests: [archived] }, now)).toEqual([
      { code: "noMicroTests" },
    ]);
  });

  it("signale chaque micro-test sans question, ou avec une question vide", () => {
    const errors = launchErrors(
      {
        deadline: null,
        microTests: [
          mt("Vide", []),
          mt("Archivées", [q("?", now)]),
          mt("Blanc", [q("Ok ?"), q("   ")]),
          mt("Archivé", [], now),
        ],
      },
      now,
    );
    expect(errors).toEqual([
      { code: "emptyMicroTest", title: "Vide" },
      { code: "emptyMicroTest", title: "Archivées" },
      { code: "emptyQuestion", title: "Blanc" },
    ]);
  });

  it("refuse une date limite passée", () => {
    const deadline = new Date("2026-12-05T11:59:59Z");
    expect(launchErrors({ deadline, microTests: [mt("A", [q("?")])] }, now)).toEqual([
      { code: "deadlinePassed" },
    ]);
  });
});
