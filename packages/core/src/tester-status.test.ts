import { describe, expect, it } from "vitest";
import type { TesterState } from "./progress";
import { SENDABLE_TESTER_STATUS } from "./scheduling";
import {
  CONTACT_KINDS,
  TESTER_ACTIONS,
  isTesterAction,
  mayContact,
  testerActionOutcome,
  testerTransition,
  type TesterAction,
} from "./tester-status";

const STATUSES: TesterState[] = [
  "INVITED",
  "ACTIVE",
  "PAUSED",
  "INACTIVE",
  "UNREACHABLE",
  "OPTED_OUT",
];

describe("testerActionOutcome", () => {
  const changes: [TesterState, TesterAction, TesterState][] = [
    ["ACTIVE", "pause", "PAUSED"],
    ["PAUSED", "resume", "ACTIVE"],
    ["INACTIVE", "resume", "ACTIVE"],
    ["UNREACHABLE", "resume", "ACTIVE"],
    ["INVITED", "stop", "OPTED_OUT"],
    ["ACTIVE", "stop", "OPTED_OUT"],
    ["PAUSED", "stop", "OPTED_OUT"],
    ["INACTIVE", "stop", "OPTED_OUT"],
    ["UNREACHABLE", "stop", "OPTED_OUT"],
  ];
  const unchanged: [TesterState, TesterAction][] = [
    ["PAUSED", "pause"],
    ["ACTIVE", "resume"],
    ["OPTED_OUT", "stop"],
  ];

  it.each(changes)("%s --%s--> %s", (from, action, to) => {
    expect(testerActionOutcome(from, action)).toEqual({ kind: "change", to });
  });

  it.each(unchanged)("%s --%s--> déjà fait", (from, action) => {
    expect(testerActionOutcome(from, action)).toEqual({ kind: "unchanged" });
  });

  // Toutes les autres combinaisons sont refusées : pause d'un testeur sans accord, inactif,
  // injoignable ou désinscrit, reprise d'un testeur sans accord ou désinscrit.
  const notAllowed = STATUSES.flatMap((from) =>
    TESTER_ACTIONS.filter(
      (action) =>
        !changes.some(([f, a]) => f === from && a === action) &&
        !unchanged.some(([f, a]) => f === from && a === action),
    ).map((action) => [from, action] as const),
  );

  it.each(notAllowed)("refuse %s --%s-->", (from, action) => {
    expect(testerActionOutcome(from, action)).toEqual({ kind: "notAllowed" });
  });

  it("réactive un testeur inactif (#26) ou injoignable (#30)", () => {
    expect(testerActionOutcome("INACTIVE", "resume")).toEqual({ kind: "change", to: "ACTIVE" });
    expect(testerActionOutcome("UNREACHABLE", "resume")).toEqual({ kind: "change", to: "ACTIVE" });
  });

  it("donne les statuts de départ de la mise à jour conditionnelle", () => {
    for (const action of TESTER_ACTIONS) {
      const { from, to } = testerTransition(action);
      for (const status of STATUSES) {
        expect(from.includes(status)).toBe(testerActionOutcome(status, action).kind === "change");
      }
      expect(from).not.toContain(to);
    }
  });
});

describe("isTesterAction", () => {
  it("reconnaît les actions, et rien d'autre", () => {
    for (const action of TESTER_ACTIONS) expect(isTesterAction(action)).toBe(true);
    for (const value of ["", "PAUSE", "finish", 1, null]) expect(isTesterAction(value)).toBe(false);
  });
});

describe("mayContact", () => {
  it("n'envoie plus rien à un testeur désinscrit, quel que soit le type de message", () => {
    for (const kind of CONTACT_KINDS) {
      expect(mayContact("OPTED_OUT", kind)).toBe(false);
    }
  });

  it("n'envoie l'accueil qu'à un testeur qui n'a pas encore accepté", () => {
    expect(STATUSES.filter((s) => mayContact(s, "WELCOME"))).toEqual(["INVITED"]);
  });

  it("n'envoie micro-tests et relances qu'à un testeur actif", () => {
    expect(STATUSES.filter((s) => mayContact(s, "MICROTEST"))).toEqual(["ACTIVE"]);
    expect(STATUSES.filter((s) => mayContact(s, "REMINDER"))).toEqual(["ACTIVE"]);
  });

  it("suit le filtre SQL du scheduler", () => {
    for (const status of STATUSES) {
      expect(mayContact(status, "MICROTEST")).toBe(status === SENDABLE_TESTER_STATUS);
    }
  });

  it("répond à une question posée même en pause ou inactif, pas avant l'accord", () => {
    expect(STATUSES.filter((s) => mayContact(s, "REPLY"))).toEqual([
      "ACTIVE",
      "PAUSED",
      "INACTIVE",
      "UNREACHABLE",
    ]);
  });

  it("n'envoie l'email de secours qu'à un testeur injoignable", () => {
    expect(STATUSES.filter((s) => mayContact(s, "FALLBACK_EMAIL"))).toEqual(["UNREACHABLE"]);
  });

  it("refuse un statut inconnu", () => {
    expect(mayContact("DELETED", "REPLY")).toBe(false);
  });
});
