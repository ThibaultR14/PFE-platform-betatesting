import { RATING_MAX, RATING_MIN, type QuestionKind, type QuestionSnapshot } from "./answers";

/*
 * Réponses regroupées par question, pour le tableau de bord du porteur (W10).
 *
 * L'agrégation se fait sur la **copie de la question telle qu'elle a été posée**
 * (`Answer.questionSnapshot`), version par version : une question modifiée en cours de campagne
 * donne une série de résultats par version, jamais un mélange.
 */

const KINDS: readonly QuestionKind[] = ["TEXT", "RATING", "SINGLE", "MULTI", "YESNO"];

/** Lit `Answer.questionSnapshot` (JSON). `null` s'il est mal formé. */
export function parseQuestionSnapshot(json: unknown): QuestionSnapshot | null {
  if (typeof json !== "object" || json === null) return null;
  const { type, prompt, options, version } = json as Record<string, unknown>;
  if (typeof type !== "string" || !(KINDS as readonly string[]).includes(type)) return null;
  if (typeof prompt !== "string") return null;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 1) return null;
  const list =
    Array.isArray(options) && options.every((o): o is string => typeof o === "string")
      ? options
      : null;
  return { type: type as QuestionKind, prompt, options: list, version };
}

interface Counts {
  /** Réponses reçues, y compris « passée ». */
  total: number;
  /** Question facultative passée (valeur `null`). */
  skipped: number;
  /** Réponses avec une valeur : la base des pourcentages. */
  answered: number;
}

export interface RatingResult extends Counts {
  kind: "RATING";
  /** Moyenne des notes, `null` sans note. */
  mean: number | null;
  /** Une barre par note, de 1 à 5, même vide. */
  distribution: { rating: number; count: number }[];
}

export interface ChoiceResult extends Counts {
  kind: "SINGLE" | "MULTI";
  /**
   * Un élément par choix proposé, dans l'ordre affiché au testeur, puis les valeurs inconnues
   * (données anciennes) à la fin. MULTI : la somme peut dépasser `answered`.
   */
  options: { label: string; count: number }[];
}

export interface YesNoResult extends Counts {
  kind: "YESNO";
  yes: number;
  no: number;
}

export interface TextResult extends Counts {
  kind: "TEXT";
  /** Réponses non vides, les plus récentes d'abord. */
  texts: { text: string; at: Date }[];
}

export type QuestionResult = RatingResult | ChoiceResult | YesNoResult | TextResult;

export interface AnswerRecord {
  value: unknown;
  createdAt: Date;
}

function counts(values: readonly unknown[], isAnswered: (v: unknown) => boolean): Counts {
  const skipped = values.filter((v) => v === null).length;
  return {
    total: values.length,
    skipped,
    answered: values.filter(isAnswered).length,
  };
}

const isRating = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= RATING_MIN && v <= RATING_MAX;

/** Agrège les réponses d'une version de question, selon son type. */
export function aggregateAnswers(
  snapshot: QuestionSnapshot,
  answers: readonly AnswerRecord[],
): QuestionResult {
  const values = answers.map((a) => a.value);
  switch (snapshot.type) {
    case "RATING": {
      const ratings = values.filter(isRating);
      const distribution = [];
      for (let rating = RATING_MIN; rating <= RATING_MAX; rating++) {
        distribution.push({ rating, count: ratings.filter((r) => r === rating).length });
      }
      return {
        kind: "RATING",
        ...counts(values, isRating),
        mean: ratings.length === 0 ? null : ratings.reduce((s, r) => s + r, 0) / ratings.length,
        distribution,
      };
    }
    case "SINGLE":
    case "MULTI": {
      const chosen = values.flatMap((v) =>
        typeof v === "string"
          ? [v]
          : Array.isArray(v)
            ? v.filter((x) => typeof x === "string")
            : [],
      );
      const labels = [...(snapshot.options ?? [])];
      for (const label of chosen) if (!labels.includes(label)) labels.push(label);
      const isAnswered = (v: unknown) =>
        (typeof v === "string" && v !== "") || (Array.isArray(v) && v.length > 0);
      return {
        kind: snapshot.type,
        ...counts(values, isAnswered),
        options: labels.map((label) => ({
          label,
          count: chosen.filter((c) => c === label).length,
        })),
      };
    }
    case "YESNO": {
      const isBool = (v: unknown) => typeof v === "boolean";
      return {
        kind: "YESNO",
        ...counts(values, isBool),
        yes: values.filter((v) => v === true).length,
        no: values.filter((v) => v === false).length,
      };
    }
    case "TEXT": {
      const isText = (v: unknown) => typeof v === "string" && v.trim() !== "";
      return {
        kind: "TEXT",
        ...counts(values, isText),
        texts: answers
          .filter((a) => isText(a.value))
          .map((a) => ({ text: (a.value as string).trim(), at: a.createdAt }))
          .sort((x, y) => y.at.getTime() - x.at.getTime()),
      };
    }
  }
}

export interface VersionResult {
  snapshot: QuestionSnapshot;
  result: QuestionResult;
}

/**
 * Regroupe les réponses d'une question par version (d'après leur `questionSnapshot`), la plus
 * récente d'abord, et agrège chaque version séparément. Les réponses au snapshot illisible sont
 * ignorées. Pour une version, la copie retenue est celle de la réponse la plus récente.
 */
export function resultsByVersion(
  answers: readonly (AnswerRecord & { questionSnapshot: unknown })[],
): VersionResult[] {
  const groups = new Map<
    number,
    { snapshot: QuestionSnapshot; at: Date; answers: AnswerRecord[] }
  >();
  for (const answer of answers) {
    const snapshot = parseQuestionSnapshot(answer.questionSnapshot);
    if (!snapshot) continue;
    const group = groups.get(snapshot.version);
    if (!group) {
      groups.set(snapshot.version, { snapshot, at: answer.createdAt, answers: [answer] });
      continue;
    }
    group.answers.push(answer);
    if (answer.createdAt > group.at) {
      group.snapshot = snapshot;
      group.at = answer.createdAt;
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.snapshot.version - a.snapshot.version)
    .map(({ snapshot, answers: group }) => ({
      snapshot,
      result: aggregateAnswers(snapshot, group),
    }));
}

/** Part d'un total en pourcentage entier (arrondi au plus proche), 0 si le total est nul. */
export function sharePercent(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 100);
}
