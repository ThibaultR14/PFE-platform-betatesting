import { describe, expect, it } from "vitest";
import { PLAN_LIMITS } from "./billing";
import {
  QUOTA_KINDS,
  canAdd,
  countOperations,
  monthStart,
  nextMonthStart,
  quotaStatus,
} from "./quota";

describe("limites des offres", () => {
  it("Gratuit : 1 campagne active, 10 testeurs, 3 opérations IA par mois", () => {
    expect(PLAN_LIMITS.FREE).toEqual({
      activeCampaigns: 1,
      testersPerCampaign: 10,
      aiGenerationsPerMonth: 3,
    });
  });

  it("Pro : 5 campagnes actives, 100 testeurs, 50 opérations IA par mois", () => {
    expect(PLAN_LIMITS.PRO).toEqual({
      activeCampaigns: 5,
      testersPerCampaign: 100,
      aiGenerationsPerMonth: 50,
    });
  });
});

describe("canAdd", () => {
  describe.each(["FREE", "PRO"] as const)("%s", (plan) => {
    it.each(QUOTA_KINDS)("%s : accepté jusqu'à la limite, refusé au-delà", (kind) => {
      const limit = PLAN_LIMITS[plan][kind];
      expect(canAdd(plan, kind, 0)).toBe(true);
      expect(canAdd(plan, kind, limit - 1)).toBe(true);
      expect(canAdd(plan, kind, limit)).toBe(false);
      expect(canAdd(plan, kind, limit + 3)).toBe(false);
    });
  });

  it("plusieurs d'un coup", () => {
    expect(canAdd("PRO", "activeCampaigns", 3, 2)).toBe(true);
    expect(canAdd("PRO", "activeCampaigns", 4, 2)).toBe(false);
  });

  it("ce que Gratuit refuse, Pro l'accepte", () => {
    expect(canAdd("FREE", "activeCampaigns", 1)).toBe(false);
    expect(canAdd("PRO", "activeCampaigns", 1)).toBe(true);
    expect(canAdd("FREE", "testersPerCampaign", 10)).toBe(false);
    expect(canAdd("PRO", "testersPerCampaign", 10)).toBe(true);
    expect(canAdd("FREE", "aiGenerationsPerMonth", 3)).toBe(false);
    expect(canAdd("PRO", "aiGenerationsPerMonth", 3)).toBe(true);
  });
});

describe("quotaStatus", () => {
  it("compte ce qui reste", () => {
    expect(quotaStatus("FREE", "testersPerCampaign", 4)).toEqual({
      kind: "testersPerCampaign",
      used: 4,
      limit: 10,
      remaining: 6,
      reached: false,
    });
  });

  it("limite atteinte", () => {
    expect(quotaStatus("FREE", "activeCampaigns", 1)).toMatchObject({
      remaining: 0,
      reached: true,
    });
    expect(quotaStatus("PRO", "activeCampaigns", 5).reached).toBe(true);
  });

  it("après un passage de Pro à Gratuit : au-delà de la limite, jamais négatif", () => {
    expect(quotaStatus("FREE", "activeCampaigns", 4)).toMatchObject({
      used: 4,
      limit: 1,
      remaining: 0,
      reached: true,
    });
  });
});

describe("countOperations", () => {
  it("les appels d'une même opération comptent pour une", () => {
    expect(
      countOperations([{ operationId: "a" }, { operationId: "a" }, { operationId: "b" }]),
    ).toBe(2);
  });

  it("une ligne sans id compte pour une opération", () => {
    expect(countOperations([{ operationId: null }, { operationId: null }])).toBe(2);
    expect(countOperations([{ operationId: null }, { operationId: "a" }])).toBe(2);
  });

  it("aucune ligne : zéro", () => {
    expect(countOperations([])).toBe(0);
  });
});

describe("monthStart / nextMonthStart (heure de Paris)", () => {
  it("en hiver (UTC+1)", () => {
    const now = new Date("2026-12-06T13:00:00Z");
    expect(monthStart(now).toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(nextMonthStart(now).toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });

  it("en été (UTC+2)", () => {
    const now = new Date("2026-07-15T10:00:00Z");
    expect(monthStart(now).toISOString()).toBe("2026-06-30T22:00:00.000Z");
    expect(nextMonthStart(now).toISOString()).toBe("2026-07-31T22:00:00.000Z");
  });

  it("le 1er à 00:30 à Paris est déjà le nouveau mois (encore la veille en UTC)", () => {
    const now = new Date("2026-11-30T23:30:00Z");
    expect(monthStart(now).toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });

  it("changement d'heure dans le mois : mars commence en UTC+1, avril en UTC+2", () => {
    const now = new Date("2026-03-20T12:00:00Z");
    expect(monthStart(now).toISOString()).toBe("2026-02-28T23:00:00.000Z");
    expect(nextMonthStart(now).toISOString()).toBe("2026-03-31T22:00:00.000Z");
  });

  it("décembre → janvier de l'année suivante", () => {
    expect(nextMonthStart(new Date("2026-12-31T12:00:00Z")).toISOString()).toBe(
      "2026-12-31T23:00:00.000Z",
    );
  });
});
