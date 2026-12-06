import { describe, expect, it } from "vitest";
import { PLAN_LIMITS, planFromSubscriptionStatus, syncedPlan } from "./billing";

describe("planFromSubscriptionStatus", () => {
  it.each(["active", "trialing", "past_due"])("%s → PRO", (status) => {
    expect(planFromSubscriptionStatus(status)).toBe("PRO");
  });
  it.each(["canceled", "unpaid", "incomplete", "incomplete_expired", "paused", "inconnu"])(
    "%s → FREE",
    (status) => {
      expect(planFromSubscriptionStatus(status)).toBe("FREE");
    },
  );
});

describe("syncedPlan", () => {
  const free = { plan: "FREE" as const, stripeSubscriptionId: null };
  const pro = { plan: "PRO" as const, stripeSubscriptionId: "sub_1" };

  it("souscrire : PRO avec l'abonnement", () => {
    expect(syncedPlan(free, { id: "sub_1", status: "active" })).toEqual(pro);
  });

  it("annuler : FREE, abonnement oublié", () => {
    expect(syncedPlan(pro, { id: "sub_1", status: "canceled" })).toEqual(free);
  });

  it("rejouer le même état : rien à changer", () => {
    expect(syncedPlan(pro, { id: "sub_1", status: "active" })).toBeNull();
    expect(syncedPlan(free, { id: "sub_1", status: "canceled" })).toBeNull();
  });

  it("un ancien abonnement annulé n'efface pas le nouveau", () => {
    expect(
      syncedPlan(
        { plan: "PRO", stripeSubscriptionId: "sub_2" },
        { id: "sub_1", status: "canceled" },
      ),
    ).toBeNull();
  });

  it("les limites Pro sont au-dessus des limites Gratuit", () => {
    for (const key of Object.keys(PLAN_LIMITS.FREE) as (keyof typeof PLAN_LIMITS.FREE)[]) {
      expect(PLAN_LIMITS.PRO[key]).toBeGreaterThan(PLAN_LIMITS.FREE[key]);
    }
  });
});
