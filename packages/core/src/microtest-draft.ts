import { parseMicroTestInput, type MicroTestFieldErrors, type MicroTestInput } from "./corpus";
import {
  parseQuestionInput,
  type QuestionFieldErrors,
  type QuestionInput,
  type RawQuestionInput,
} from "./questions";

/*
 * Brouillon d'un micro-test construit sur la page de création (#82) : le micro-test et toutes
 * ses questions, validés ensemble avant d'être créés dans une seule transaction.
 */

export const MICROTEST_DRAFT_LIMITS = {
  /** Au-delà, le testeur répond à trop de questions d'affilée dans Discord. */
  questionsMax: 15,
} as const;

/** Ce que la page envoie : les champs du micro-test, puis chaque question telle que saisie. */
export interface RawMicroTestDraft {
  title?: unknown;
  instructions?: unknown;
  estimatedMinutes?: unknown;
  questions?: unknown;
}

export interface MicroTestDraft {
  microTest: MicroTestInput;
  questions: QuestionInput[];
}

export interface MicroTestDraftErrors {
  microTest: MicroTestFieldErrors;
  /** Une entrée par question envoyée, `null` si elle est valide. */
  questions: (QuestionFieldErrors | null)[];
  tooManyQuestions: boolean;
}

export type ParsedMicroTestDraft =
  { ok: true; value: MicroTestDraft } | { ok: false; errors: MicroTestDraftErrors };

const asQuestion = (raw: unknown): RawQuestionInput =>
  typeof raw === "object" && raw !== null ? (raw as RawQuestionInput) : {};

/** Valide le micro-test et chacune de ses questions ; toutes les erreurs sont renvoyées d'un coup. */
export function parseMicroTestDraft(raw: RawMicroTestDraft): ParsedMicroTestDraft {
  const microTest = parseMicroTestInput({
    title: raw.title,
    instructions: raw.instructions,
    estimatedMinutes:
      typeof raw.estimatedMinutes === "number"
        ? String(raw.estimatedMinutes)
        : raw.estimatedMinutes,
  });
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];
  const tooManyQuestions = rawQuestions.length > MICROTEST_DRAFT_LIMITS.questionsMax;
  const questions = rawQuestions.map((q) => parseQuestionInput(asQuestion(q)));

  if (microTest.ok && !tooManyQuestions && questions.every((q) => q.ok)) {
    return {
      ok: true,
      value: {
        microTest: microTest.value,
        questions: questions.flatMap((q) => (q.ok ? [q.value] : [])),
      },
    };
  }
  return {
    ok: false,
    errors: {
      microTest: microTest.ok ? {} : microTest.errors,
      questions: questions.map((q) => (q.ok ? null : q.errors)),
      tooManyQuestions,
    },
  };
}
