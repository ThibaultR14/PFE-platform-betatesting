import { describe, expect, it } from "vitest";
import {
  campaignOver,
  fallbackEmailAssignment,
  fallbackEmailSent,
  type FallbackCandidate,
} from "./fallback-email";

const now = new Date("2026-12-10T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000);

describe("fallbackEmailSent", () => {
  it("rien n'est parti : l'email est à envoyer", () => {
    expect(fallbackEmailSent({ lastEmailAt: null, lastDmSentAt: null })).toBe(false);
    expect(fallbackEmailSent({ lastEmailAt: null, lastDmSentAt: hoursAgo(2) })).toBe(false);
  });

  it("un email est parti après le dernier message privé réussi : déjà fait", () => {
    expect(fallbackEmailSent({ lastEmailAt: hoursAgo(1), lastDmSentAt: hoursAgo(2) })).toBe(true);
    expect(fallbackEmailSent({ lastEmailAt: hoursAgo(1), lastDmSentAt: null })).toBe(true);
  });

  it("un message privé est passé depuis l'email : nouvel incident, nouvel email", () => {
    expect(fallbackEmailSent({ lastEmailAt: hoursAgo(5), lastDmSentAt: hoursAgo(2) })).toBe(false);
  });
});

describe("fallbackEmailAssignment", () => {
  const candidate = (overrides: Partial<FallbackCandidate> = {}): FallbackCandidate => ({
    id: "a1",
    status: "SCHEDULED",
    scheduledAt: hoursAgo(1),
    tester: { status: "UNREACHABLE", consentAt: hoursAgo(100) },
    campaign: { status: "ACTIVE", deadline: null },
    microTest: { archivedAt: null },
    ...overrides,
  });

  it("préfère le micro-test envoyé pas fini", () => {
    const result = fallbackEmailAssignment(
      [candidate({ id: "due" }), candidate({ id: "open", status: "IN_PROGRESS" })],
      now,
    );
    expect(result).toEqual({ kind: "open", assignmentId: "open" });
  });

  it("ignore un micro-test ouvert mais archivé", () => {
    const archived = candidate({ id: "x", status: "SENT", microTest: { archivedAt: hoursAgo(1) } });
    expect(fallbackEmailAssignment([archived], now)).toBeNull();
  });

  it("prend un micro-test planifié arrivé à échéance, même si le testeur est injoignable", () => {
    expect(fallbackEmailAssignment([candidate()], now)).toEqual({
      kind: "due",
      assignmentId: "a1",
    });
  });

  it("rien si le micro-test planifié n'est pas encore dû ou ne peut pas partir", () => {
    const cases = [
      candidate({ scheduledAt: new Date(now.getTime() + 1000) }),
      candidate({ campaign: { status: "PAUSED", deadline: null } }),
      candidate({ campaign: { status: "ACTIVE", deadline: hoursAgo(1) } }),
      candidate({ microTest: { archivedAt: hoursAgo(1) } }),
      candidate({ tester: { status: "UNREACHABLE", consentAt: null } }),
      candidate({ status: "COMPLETED" }),
    ];
    for (const c of cases) expect(fallbackEmailAssignment([c], now)).toBeNull();
  });
});

describe("campaignOver", () => {
  it("terminée ou date limite passée", () => {
    expect(campaignOver({ status: "DONE", deadline: null }, now)).toBe(true);
    expect(campaignOver({ status: "ACTIVE", deadline: hoursAgo(1) }, now)).toBe(true);
  });

  it("en cours ou en pause, avant la date limite", () => {
    expect(campaignOver({ status: "ACTIVE", deadline: null }, now)).toBe(false);
    expect(campaignOver({ status: "PAUSED", deadline: new Date(now.getTime() + 1000) }, now)).toBe(
      false,
    );
  });
});
