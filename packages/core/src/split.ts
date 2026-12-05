import { z } from "zod";
import { parseMicroTestInput, type MicroTestInput } from "./corpus";

/**
 * Découpage du corpus en micro-tests (SPEC : ~5 minutes, 3 à 5 questions chacun).
 * Un découpage range des questions existantes dans des groupes : il n'en invente, n'en perd ni
 * n'en duplique aucune.
 */

/** Nombre de questions d'un micro-test découpé. */
export const MICROTEST_QUESTIONS = { min: 3, max: 5 } as const;

export type SplitError =
  | { code: "groupSize"; group: number; size: number }
  | { code: "unknownQuestion"; group: number; questionId: string }
  | { code: "duplicateQuestion"; group: number; questionId: string }
  | { code: "missingQuestion"; questionId: string }
  | { code: "tooFewQuestions"; count: number };

/** Peut-on découper `count` questions en groupes de 3 à 5 ? (oui dès qu'il y en a 3) */
export function canSplit(count: number): boolean {
  return count >= MICROTEST_QUESTIONS.min;
}

/** Nombre de micro-tests possible pour `count` questions : de ⌈count / 5⌉ à ⌊count / 3⌋. */
export function splitGroupRange(count: number): { min: number; max: number } {
  return {
    min: Math.ceil(count / MICROTEST_QUESTIONS.max),
    max: Math.floor(count / MICROTEST_QUESTIONS.min),
  };
}

/**
 * Vérifie que `groups` (ids de questions par micro-test) est un découpage de `questionIds` :
 * chaque question exactement une fois, rien d'inconnu, 3 à 5 questions par groupe.
 * Renvoie la liste des erreurs (vide si le découpage est valide). Les groupes sont numérotés à
 * partir de 1.
 */
export function checkSplit(
  questionIds: readonly string[],
  groups: readonly (readonly string[])[],
): SplitError[] {
  if (!canSplit(questionIds.length)) {
    return [{ code: "tooFewQuestions", count: questionIds.length }];
  }
  const known = new Set(questionIds);
  const seen = new Set<string>();
  const errors: SplitError[] = [];

  groups.forEach((ids, index) => {
    const group = index + 1;
    if (ids.length < MICROTEST_QUESTIONS.min || ids.length > MICROTEST_QUESTIONS.max) {
      errors.push({ code: "groupSize", group, size: ids.length });
    }
    for (const questionId of ids) {
      if (!known.has(questionId)) {
        errors.push({ code: "unknownQuestion", group, questionId });
      } else if (seen.has(questionId)) {
        errors.push({ code: "duplicateQuestion", group, questionId });
      } else {
        seen.add(questionId);
      }
    }
  });
  for (const questionId of questionIds) {
    if (!seen.has(questionId)) errors.push({ code: "missingQuestion", questionId });
  }
  return errors;
}

/**
 * Découpage simple, sans IA : dans l'ordre, en groupes aussi égaux que possible, au plus 5
 * questions chacun. Sert au fournisseur d'IA simulé et de repère dans les tests.
 */
export function evenSplit<T>(items: readonly T[]): T[][] {
  if (!canSplit(items.length)) return [];
  const groups = splitGroupRange(items.length).min;
  const base = Math.floor(items.length / groups);
  const extra = items.length % groups;
  const result: T[][] = [];
  let start = 0;
  for (let i = 0; i < groups; i++) {
    const size = base + (i < extra ? 1 : 0);
    result.push(items.slice(start, start + size));
    start += size;
  }
  return result;
}

/** Un micro-test d'un découpage : ses champs, et les ids de ses questions dans l'ordre. */
export interface SplitGroup {
  microTest: MicroTestInput;
  questionIds: string[];
}

const ProposalSchema = z
  .array(
    z.object({
      title: z.string(),
      instructions: z.string().nullable(),
      estimatedMinutes: z.number().int(),
      questionIds: z.array(z.string()).max(50),
    }),
  )
  .min(1)
  .max(100);

/**
 * Lit un découpage reçu du navigateur (on ne lui fait pas confiance) : forme, puis règles de
 * l'éditeur pour chaque micro-test. `null` si quelque chose ne va pas. Le découpage exact des
 * questions (`checkSplit`) se vérifie ensuite, contre le corpus actuel.
 */
export function parseSplitGroups(input: unknown): SplitGroup[] | null {
  const parsed = ProposalSchema.safeParse(input);
  if (!parsed.success) return null;
  const groups: SplitGroup[] = [];
  for (const mt of parsed.data) {
    const fields = parseMicroTestInput({
      title: mt.title,
      instructions: mt.instructions ?? "",
      estimatedMinutes: String(mt.estimatedMinutes),
    });
    if (!fields.ok) return null;
    groups.push({ microTest: fields.value, questionIds: mt.questionIds });
  }
  return groups;
}
