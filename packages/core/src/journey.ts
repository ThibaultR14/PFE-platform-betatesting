import { activeInOrder, type Ordered } from "./order";
import type { AssignmentState } from "./progress";
import { beforeDeadline } from "./scheduling";

/*
 * Où en est un testeur dans sa campagne, vu par lui (boutons « Où j'en suis ? » et
 * « Jusqu'à quand ? » du bot, #27). Le tableau de bord du porteur a sa propre vue (`progress.ts`).
 */

export interface JourneyAssignment {
  microTestId: string;
  status: AssignmentState;
  scheduledAt: Date;
  /** Rang (à partir de 0) de la question en cours, tenu à jour par les réponses. */
  currentQuestionIdx: number;
}

export interface TesterJourney<M extends Ordered> {
  /** Micro-tests actifs de la campagne. */
  total: number;
  /** Micro-tests actifs terminés. */
  completed: number;
  /** Micro-tests actifs pas encore terminés, celui en cours compris. */
  remaining: number;
  /** Micro-test envoyé et pas encore fini, avec le rang de la question en cours. */
  current: { microTest: M; questionIndex: number } | null;
  /**
   * Date d'envoi du prochain micro-test planifié. `null` s'il n'y en a pas encore (il est planifié
   * quand le micro-test en cours se termine) ou s'il tomberait après la date limite.
   */
  nextAt: Date | null;
}

const OPEN: ReadonlySet<AssignmentState> = new Set(["SENT", "IN_PROGRESS"]);
const DONE: ReadonlySet<AssignmentState> = new Set(["COMPLETED", "SKIPPED"]);

/**
 * Progression d'un testeur : micro-tests actifs terminés et restants, micro-test en cours, et date
 * du suivant. `microTests` peut contenir des micro-tests archivés : ils ne comptent pas, sauf s'ils
 * sont en cours (un micro-test archivé après son envoi peut encore être fini).
 */
export function testerJourney<M extends Ordered>(
  microTests: readonly M[],
  assignments: readonly JourneyAssignment[],
  deadline: Date | null,
): TesterJourney<M> {
  const active = activeInOrder(microTests);
  const activeIds = new Set(active.map((mt) => mt.id));
  const byMicroTest = new Map(assignments.map((a) => [a.microTestId, a]));

  const completed = active.filter((mt) => byMicroTest.get(mt.id)?.status === "COMPLETED").length;
  const remaining = active.filter((mt) => {
    const status = byMicroTest.get(mt.id)?.status;
    return status === undefined || !DONE.has(status);
  }).length;

  const open = assignments.find((a) => OPEN.has(a.status));
  const openMicroTest = open && microTests.find((mt) => mt.id === open.microTestId);
  const current =
    open && openMicroTest
      ? { microTest: openMicroTest, questionIndex: open.currentQuestionIdx }
      : null;

  const next = assignments
    .filter((a) => a.status === "SCHEDULED" && activeIds.has(a.microTestId))
    .map((a) => a.scheduledAt)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const nextAt = next && beforeDeadline(deadline, next) ? next : null;

  return { total: active.length, completed, remaining, current, nextAt };
}

/** Rang d'un micro-test (à partir de 1) parmi les micro-tests actifs, et leur nombre. */
export interface JourneyStep {
  number: number;
  total: number;
}

/**
 * Rang d'un micro-test parmi les micro-tests actifs de la campagne, dans l'ordre d'envoi, et leur
 * nombre (le `total` de `testerJourney`) : « micro-test 2 sur 4 » dans les messages du bot (#100).
 * `null` si le micro-test est archivé (envoyé puis archivé, il peut encore être fini) ou absent :
 * il n'a pas de rang.
 */
export function microTestStep<M extends Ordered>(
  microTests: readonly M[],
  microTestId: string,
): JourneyStep | null {
  const active = activeInOrder(microTests);
  const index = active.findIndex((mt) => mt.id === microTestId);
  return index === -1 ? null : { number: index + 1, total: active.length };
}
