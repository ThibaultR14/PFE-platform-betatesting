import { describe, expect, it } from "vitest";
import {
  cellState,
  completionPercent,
  completionRate,
  progressMatrix,
  type ProgressAssignment,
  type ProgressTester,
  type TesterState,
} from "./progress";

const now = new Date("2026-12-05T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

const mts = [
  { id: "mt1", position: 0, archivedAt: null },
  { id: "mt2", position: 1, archivedAt: null },
  { id: "mt3", position: 2, archivedAt: null },
];

const a = (
  microTestId: string,
  status: ProgressAssignment["status"],
  sentHoursAgo: number | null = null,
): ProgressAssignment => ({
  microTestId,
  status,
  sentAt: sentHoursAgo === null ? null : hoursAgo(sentHoursAgo),
});

const tester = (
  id: string,
  status: TesterState,
  assignments: ProgressAssignment[],
): ProgressTester => ({ id, status, assignments });

describe("cellState", () => {
  it("donne le statut de l'assignment, ou NONE sans assignment", () => {
    expect(cellState(undefined, 24, now)).toBe("NONE");
    expect(cellState(a("mt1", "SCHEDULED"), 24, now)).toBe("SCHEDULED");
    expect(cellState(a("mt1", "SENT", 2), 24, now)).toBe("SENT");
    expect(cellState(a("mt1", "COMPLETED", 100), 24, now)).toBe("COMPLETED");
  });

  it("passe en LATE quand la première relance est due", () => {
    expect(cellState(a("mt1", "SENT", 24), 24, now)).toBe("LATE");
    expect(cellState(a("mt1", "IN_PROGRESS", 30), 24, now)).toBe("LATE");
    expect(cellState(a("mt1", "IN_PROGRESS", 23.9), 24, now)).toBe("IN_PROGRESS");
    // Un micro-test fini ou passé n'est jamais en retard.
    expect(cellState(a("mt1", "SKIPPED", 100), 24, now)).toBe("SKIPPED");
  });
});

describe("progressMatrix", () => {
  it("une case par micro-test actif, dans l'ordre, archivés exclus", () => {
    const microTests = [
      { id: "mt2", position: 1, archivedAt: null },
      { id: "old", position: 0, archivedAt: now },
      { id: "mt1", position: 0, archivedAt: null },
    ];
    const [row] = progressMatrix(
      [
        tester("t", "ACTIVE", [
          a("mt1", "COMPLETED", 50),
          a("old", "COMPLETED", 60),
          a("mt2", "SENT", 30),
        ]),
      ],
      microTests,
      24,
      now,
    );
    expect(row?.cells).toEqual([
      { microTestId: "mt1", state: "COMPLETED" },
      { microTestId: "mt2", state: "LATE" },
    ]);
    expect(row?.completed).toBe(1);
    expect(row?.late).toBe(true);
  });
});

describe("completionRate", () => {
  it("micro-tests terminés / (testeurs × micro-tests actifs)", () => {
    const rate = completionRate(
      [
        tester("alice", "ACTIVE", [
          a("mt1", "COMPLETED"),
          a("mt2", "COMPLETED"),
          a("mt3", "SENT", 1),
        ]),
        tester("bob", "ACTIVE", [a("mt1", "COMPLETED"), a("mt2", "IN_PROGRESS", 1)]),
      ],
      mts,
    );
    expect(rate).toEqual({ completed: 3, expected: 6, rate: 0.5 });
  });

  it("exclut les testeurs désinscrits, même s'ils avaient terminé des micro-tests", () => {
    const rate = completionRate(
      [
        tester("alice", "ACTIVE", [a("mt1", "COMPLETED")]),
        tester("emma", "OPTED_OUT", [a("mt1", "COMPLETED"), a("mt2", "COMPLETED")]),
      ],
      mts,
    );
    expect(rate).toEqual({ completed: 1, expected: 3, rate: 1 / 3 });
  });

  it("compte les inactifs et injoignables, qui font baisser le taux", () => {
    const rate = completionRate(
      [
        tester("alice", "ACTIVE", [a("mt1", "COMPLETED")]),
        tester("chloe", "INACTIVE", []),
        tester("david", "UNREACHABLE", []),
      ],
      [mts[0]!],
    );
    expect(rate.rate).toBeCloseTo(1 / 3);
  });

  it("ignore les micro-tests archivés", () => {
    const rate = completionRate(
      [tester("alice", "ACTIVE", [a("mt1", "COMPLETED"), a("old", "COMPLETED")])],
      [mts[0]!, { id: "old", position: 1, archivedAt: now }],
    );
    expect(rate).toEqual({ completed: 1, expected: 1, rate: 1 });
  });

  it("vaut null sans testeur compté ou sans micro-test", () => {
    expect(completionRate([], mts).rate).toBeNull();
    expect(completionRate([tester("emma", "OPTED_OUT", [])], mts).rate).toBeNull();
    expect(completionRate([tester("alice", "ACTIVE", [])], []).rate).toBeNull();
  });
});

describe("completionPercent", () => {
  it("arrondit à l'unité inférieure", () => {
    expect(completionPercent(0.996)).toBe(99);
    expect(completionPercent(1)).toBe(100);
    expect(completionPercent(1 / 3)).toBe(33);
    expect(completionPercent(null)).toBeNull();
  });
});
