import { activeInOrder, type Ordered } from "./order";
import { hoursBetween } from "./time";

/*
 * Progression des testeurs d'une campagne (tableau de bord du porteur, W9).
 *
 * « En retard » n'est pas un statut enregistré : un micro-test envoyé (SENT ou IN_PROGRESS) est en
 * retard quand la première relance est due, soit `reminder1Hours` après son envoi.
 */

export type AssignmentState = "SCHEDULED" | "SENT" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";
export type TesterState =
  "INVITED" | "ACTIVE" | "PAUSED" | "INACTIVE" | "UNREACHABLE" | "OPTED_OUT";

/** État d'une case de la matrice : le statut de l'assignment, `LATE`, ou `NONE` (pas encore attribué). */
export type CellState = AssignmentState | "LATE" | "NONE";

export interface ProgressAssignment {
  microTestId: string;
  status: AssignmentState;
  sentAt: Date | null;
}

export interface ProgressTester {
  id: string;
  status: TesterState;
  assignments: readonly ProgressAssignment[];
}

/** Vrai si le micro-test a été envoyé, n'est pas fini, et que la première relance est due. */
export function isLate(assignment: ProgressAssignment, reminder1Hours: number, now: Date): boolean {
  return (
    (assignment.status === "SENT" || assignment.status === "IN_PROGRESS") &&
    assignment.sentAt !== null &&
    hoursBetween(assignment.sentAt, now) >= reminder1Hours
  );
}

export function cellState(
  assignment: ProgressAssignment | undefined,
  reminder1Hours: number,
  now: Date,
): CellState {
  if (!assignment) return "NONE";
  return isLate(assignment, reminder1Hours, now) ? "LATE" : assignment.status;
}

export interface TesterProgress<T extends ProgressTester> {
  tester: T;
  /** Une case par micro-test actif, dans l'ordre du corpus. */
  cells: { microTestId: string; state: CellState }[];
  /** Micro-tests actifs terminés. */
  completed: number;
  /** Vrai si au moins un micro-test envoyé est en retard. */
  late: boolean;
}

/** Ligne de la matrice pour chaque testeur : une case par micro-test actif. */
export function progressMatrix<T extends ProgressTester>(
  testers: readonly T[],
  microTests: readonly Ordered[],
  reminder1Hours: number,
  now: Date,
): TesterProgress<T>[] {
  const columns = activeInOrder(microTests);
  return testers.map((tester) => {
    const byMicroTest = new Map(tester.assignments.map((a) => [a.microTestId, a]));
    const cells = columns.map((mt) => ({
      microTestId: mt.id,
      state: cellState(byMicroTest.get(mt.id), reminder1Hours, now),
    }));
    return {
      tester,
      cells,
      completed: cells.filter((c) => c.state === "COMPLETED").length,
      late: cells.some((c) => c.state === "LATE"),
    };
  });
}

export interface CompletionRate {
  /** Micro-tests terminés, tous testeurs comptés. */
  completed: number;
  /** Micro-tests attendus : testeurs comptés × micro-tests actifs. */
  expected: number;
  /** Entre 0 et 1 ; `null` sans testeur compté ou sans micro-test. */
  rate: number | null;
}

/**
 * Taux de complétion de la campagne : micro-tests actifs terminés / (testeurs × micro-tests actifs).
 * Les testeurs désinscrits (`OPTED_OUT`) sont exclus : ils ne feront plus rien. Les autres comptent,
 * y compris inactifs ou injoignables (c'est justement ce que le porteur doit voir).
 */
export function completionRate(
  testers: readonly ProgressTester[],
  microTests: readonly Ordered[],
): CompletionRate {
  const active = new Set(activeInOrder(microTests).map((mt) => mt.id));
  const counted = testers.filter((t) => t.status !== "OPTED_OUT");
  const completed = counted.reduce(
    (sum, t) =>
      sum +
      t.assignments.filter((a) => a.status === "COMPLETED" && active.has(a.microTestId)).length,
    0,
  );
  const expected = counted.length * active.size;
  return { completed, expected, rate: expected === 0 ? null : completed / expected };
}

/** Pourcentage entier pour l'affichage (arrondi à l'unité inférieure : 99,6 % n'est pas 100 %). */
export function completionPercent(rate: number | null): number | null {
  return rate === null ? null : Math.floor(rate * 100);
}
