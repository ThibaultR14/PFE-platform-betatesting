import { z } from "zod";
import { OPTIONS_MAX, questionOptions, type QuestionKind } from "./answers";

/**
 * Règles de l'éditeur de questions. Les limites suivent ce que le bot peut afficher dans Discord
 * sans couper le texte (apps/bot/src/microtest/message.ts).
 */
export const QUESTION_LIMITS = {
  /** Au-delà, le bot coupe l'énoncé (`PROMPT_MAX`). */
  promptMax: 500,
  /** Libellé d'un bouton ou d'une option de menu Discord. */
  optionMax: 80,
  optionsMin: 2,
  /** Options d'un menu de sélection Discord. */
  optionsMax: OPTIONS_MAX,
} as const;

export const QUESTION_KINDS: readonly QuestionKind[] = [
  "TEXT",
  "RATING",
  "SINGLE",
  "MULTI",
  "YESNO",
];

/** Types dont la question porte une liste de choix. */
export function hasOptions(type: QuestionKind): boolean {
  return type === "SINGLE" || type === "MULTI";
}

export const QUESTION_FIELDS = ["type", "prompt", "options"] as const;

export type QuestionField = (typeof QUESTION_FIELDS)[number];

export type QuestionInputError =
  | "invalidType"
  | "required"
  | "tooLong"
  | "tooFewOptions"
  | "tooManyOptions"
  | "optionTooLong"
  | "duplicateOptions";

const ERRORS: readonly QuestionInputError[] = [
  "invalidType",
  "required",
  "tooLong",
  "tooFewOptions",
  "tooManyOptions",
  "optionTooLong",
  "duplicateOptions",
];

export interface QuestionInput {
  type: QuestionKind;
  prompt: string;
  /** Les choix (SINGLE, MULTI), `null` pour les autres types. */
  options: string[] | null;
  required: boolean;
}

export type QuestionFieldErrors = Partial<Record<QuestionField, QuestionInputError>>;

export type ParsedQuestionInput =
  { ok: true; value: QuestionInput } | { ok: false; errors: QuestionFieldErrors };

/** Valeurs brutes : `options` est la liste de `FormData.getAll("options")`. */
export interface RawQuestionInput {
  type?: unknown;
  prompt?: unknown;
  options?: unknown;
  required?: unknown;
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const schema = z
  .object({
    type: z.enum(["TEXT", "RATING", "SINGLE", "MULTI", "YESNO"], { error: "invalidType" }),
    prompt: z
      .string()
      .min(1, { error: "required" })
      .max(QUESTION_LIMITS.promptMax, { error: "tooLong" }),
    options: z.array(z.string()),
    required: z.boolean(),
  })
  .transform((input, ctx): QuestionInput => {
    if (!hasOptions(input.type)) return { ...input, options: null };
    const options = input.options.filter((option) => option !== "");
    const issue = (message: QuestionInputError) => {
      ctx.addIssue({ code: "custom", path: ["options"], message });
      return z.NEVER;
    };
    if (options.length < QUESTION_LIMITS.optionsMin) return issue("tooFewOptions");
    if (options.length > QUESTION_LIMITS.optionsMax) return issue("tooManyOptions");
    if (options.some((option) => option.length > QUESTION_LIMITS.optionMax)) {
      return issue("optionTooLong");
    }
    const keys = options.map((option) => option.toLocaleLowerCase("fr"));
    if (new Set(keys).size !== keys.length) return issue("duplicateOptions");
    return { ...input, options };
  });

/**
 * Vérifie et normalise une question saisie : espaces retirés, choix vides ignorés,
 * choix gardés seulement pour SINGLE et MULTI. Une erreur par champ.
 */
export function parseQuestionInput(raw: RawQuestionInput): ParsedQuestionInput {
  const options = Array.isArray(raw.options) ? raw.options.map(text) : [];
  const result = schema.safeParse({
    type: text(raw.type),
    prompt: text(raw.prompt),
    options,
    required: raw.required === true || raw.required === "on" || raw.required === "true",
  });
  if (result.success) return { ok: true, value: result.data };

  const errors: QuestionFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = QUESTION_FIELDS.find((f) => f === issue.path[0]);
    const code = ERRORS.find((e) => e === issue.message);
    if (field && code && !errors[field]) errors[field] = code;
  }
  return { ok: false, errors };
}

/** Ce que la comparaison a besoin de savoir de la question enregistrée. */
export interface StoredQuestion {
  type: QuestionKind;
  prompt: string;
  options: unknown;
  required: boolean;
  version: number;
}

/** Vrai si la saisie change ce que le testeur voit ou peut répondre. */
export function questionChanged(current: StoredQuestion, next: QuestionInput): boolean {
  const before = hasOptions(current.type) ? questionOptions(current.options) : null;
  return (
    current.type !== next.type ||
    current.prompt !== next.prompt ||
    current.required !== next.required ||
    JSON.stringify(before) !== JSON.stringify(next.options)
  );
}

/**
 * Version après modification : +1 si la question change alors que son micro-test a déjà été
 * envoyé (`posed`). Le bot refuse alors un clic sur l'ancienne version et repose la question.
 */
export function nextQuestionVersion(
  current: StoredQuestion,
  next: QuestionInput,
  posed: boolean,
): number {
  return posed && questionChanged(current, next) ? current.version + 1 : current.version;
}

/**
 * Refus d'une modification : le type ne change plus dès qu'il y a des réponses, sinon les
 * statistiques mélangeraient des valeurs incompatibles (une note et un texte…).
 */
export function questionUpdateError(
  current: StoredQuestion,
  next: QuestionInput,
  answerCount: number,
): "typeLocked" | null {
  return answerCount > 0 && current.type !== next.type ? "typeLocked" : null;
}
