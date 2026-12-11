import { campaignOver } from "./fallback-email";
import { testerJourney } from "./journey";
import { activeInOrder, type Ordered } from "./order";
import type { AssignmentState } from "./progress";
import { OPEN_ASSIGNMENT_STATUSES } from "./reminders";
import { PENDING_ASSIGNMENT_STATUS, SENDABLE_CAMPAIGN_STATUS } from "./scheduling";
import { mayContact } from "./tester-status";

/*
 * Commande `/suivant` (#105) : le testeur demande le micro-test suivant sans attendre le délai
 * entre deux micro-tests (`cadenceHours`). Seul ce délai est levé : les autres conditions d'envoi
 * (`isDue`) restent.
 */

export interface NextNowMicroTest extends Ordered {
  title: string;
  /** Nombre de questions actives. */
  questionCount: number;
}

export interface NextNowAssignment {
  id: string;
  microTestId: string;
  status: AssignmentState;
  scheduledAt: Date;
  /** Rang (à partir de 0) de la question en cours. */
  currentQuestionIdx: number;
}

export interface NextNowInput<M extends NextNowMicroTest> {
  tester: { status: string; consentAt: Date | null };
  campaign: { status: string; deadline: Date | null };
  microTests: readonly M[];
  assignments: readonly NextNowAssignment[];
}

/**
 * Ce que fait `/suivant` :
 * - `send` : envoyer cet assignment maintenant ;
 * - `testerState` : le testeur ne reçoit rien dans son statut (pause, inactif, injoignable, pas
 *   d'accord) ;
 * - `campaignOver` : campagne terminée ou date limite passée ; `campaignPaused` : en pause ;
 * - `inProgress` : un micro-test est en cours, à finir d'abord (avec le rang de sa question) ;
 * - `allDone` : plus aucun micro-test à faire ;
 * - `notReady` : il en reste, mais aucun n'est planifié et envoyable (archivé, sans question, ou
 *   ajouté après coup) : le scheduler s'en chargera.
 */
export type NextNowDecision<M extends NextNowMicroTest> =
  | { kind: "send"; assignmentId: string }
  | { kind: "testerState" }
  | { kind: "campaignOver" }
  | { kind: "campaignPaused" }
  | { kind: "inProgress"; microTest: M | null; questionIndex: number }
  | { kind: "allDone" }
  | { kind: "notReady" };

const OPEN: ReadonlySet<string> = new Set(OPEN_ASSIGNMENT_STATUSES);

/**
 * Décide ce que fait `/suivant`. Mêmes conditions que `isDue`, sauf `scheduledAt <= now`, et un
 * micro-test à la fois : avec un micro-test en cours, le suivant n'est pas encore planifié.
 * `send` désigne le plus ancien assignment planifié dont le micro-test est actif et a au moins une
 * question (le scheduler n'enverrait pas les autres).
 */
export function nextNowDecision<M extends NextNowMicroTest>(
  input: NextNowInput<M>,
  now: Date,
): NextNowDecision<M> {
  const { tester, campaign, microTests, assignments } = input;
  if (!mayContact(tester.status, "MICROTEST") || tester.consentAt === null) {
    return { kind: "testerState" };
  }
  if (campaignOver(campaign, now)) return { kind: "campaignOver" };
  if (campaign.status !== SENDABLE_CAMPAIGN_STATUS) return { kind: "campaignPaused" };

  const open = assignments.find((a) => OPEN.has(a.status));
  if (open) {
    return {
      kind: "inProgress",
      microTest: microTests.find((mt) => mt.id === open.microTestId) ?? null,
      questionIndex: open.currentQuestionIdx,
    };
  }

  const sendable = new Set(
    activeInOrder(microTests)
      .filter((mt) => mt.questionCount > 0)
      .map((mt) => mt.id),
  );
  const next = assignments
    .filter((a) => a.status === PENDING_ASSIGNMENT_STATUS && sendable.has(a.microTestId))
    .sort(
      (a, b) => a.scheduledAt.getTime() - b.scheduledAt.getTime() || a.id.localeCompare(b.id),
    )[0];
  if (next) return { kind: "send", assignmentId: next.id };

  const { remaining } = testerJourney(microTests, assignments, campaign.deadline);
  return remaining === 0 ? { kind: "allDone" } : { kind: "notReady" };
}
