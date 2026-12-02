import { z } from "zod";

/**
 * Règles de l'éditeur de corpus (micro-tests). Comme pour les campagnes, la saisie renvoie
 * des codes d'erreur par champ, que le site traduit.
 */

export const MICROTEST_LIMITS = {
  titleMax: 120,
  instructionsMax: 2_000,
  minutesMin: 1,
  minutesMax: 30,
  /** Durée proposée par défaut : un micro-test vise ~5 minutes (SPEC). */
  minutesDefault: 5,
} as const;

export const MICROTEST_FIELDS = ["title", "instructions", "estimatedMinutes"] as const;

export type MicroTestField = (typeof MICROTEST_FIELDS)[number];

export type MicroTestInputError = "required" | "tooLong" | "notANumber" | "outOfRange";

const ERRORS: readonly MicroTestInputError[] = ["required", "tooLong", "notANumber", "outOfRange"];

export interface MicroTestInput {
  title: string;
  instructions: string | null;
  estimatedMinutes: number;
}

export type MicroTestFieldErrors = Partial<Record<MicroTestField, MicroTestInputError>>;

export type ParsedMicroTestInput =
  { ok: true; value: MicroTestInput } | { ok: false; errors: MicroTestFieldErrors };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const schema = z.object({
  title: z
    .string()
    .min(1, { error: "required" })
    .max(MICROTEST_LIMITS.titleMax, { error: "tooLong" }),
  instructions: z
    .string()
    .max(MICROTEST_LIMITS.instructionsMax, { error: "tooLong" })
    .transform((v) => v || null),
  estimatedMinutes: z.string().transform((v, ctx): number => {
    if (v === "") {
      ctx.addIssue({ code: "custom", message: "required" });
      return z.NEVER;
    }
    if (!/^\d+$/.test(v)) {
      ctx.addIssue({ code: "custom", message: "notANumber" });
      return z.NEVER;
    }
    const minutes = Number(v);
    if (minutes < MICROTEST_LIMITS.minutesMin || minutes > MICROTEST_LIMITS.minutesMax) {
      ctx.addIssue({ code: "custom", message: "outOfRange" });
      return z.NEVER;
    }
    return minutes;
  }),
});

/** Vérifie et normalise un micro-test saisi (valeurs brutes de `FormData`). */
export function parseMicroTestInput(
  raw: Partial<Record<MicroTestField, unknown>>,
): ParsedMicroTestInput {
  const input = Object.fromEntries(MICROTEST_FIELDS.map((field) => [field, text(raw[field])]));
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, value: result.data };

  const errors: MicroTestFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = MICROTEST_FIELDS.find((f) => f === issue.path[0]);
    const code = ERRORS.find((e) => e === issue.message);
    if (field && code && !errors[field]) errors[field] = code;
  }
  return { ok: false, errors };
}

/**
 * Nouvelles positions (0, 1, 2…) des micro-tests actifs, dans l'ordre demandé.
 * `null` si la liste demandée ne contient pas exactement les micro-tests actifs actuels
 * (doublon, id inconnu ou manquant : la page n'était plus à jour).
 */
export function reorderedPositions(
  activeIds: readonly string[],
  requestedIds: readonly string[],
): { id: string; position: number }[] | null {
  const active = new Set(activeIds);
  const requested = new Set(requestedIds);
  if (
    requested.size !== requestedIds.length ||
    requested.size !== active.size ||
    requestedIds.some((id) => !active.has(id))
  ) {
    return null;
  }
  return requestedIds.map((id, position) => ({ id, position }));
}

/**
 * Supprimer un micro-test : on l'**archive** dès qu'un testeur l'a reçu ou doit le recevoir
 * (au moins un assignment), pour garder ses réponses ; sinon on l'efface.
 */
export function removalMode(assignmentCount: number): "archive" | "delete" {
  return assignmentCount > 0 ? "archive" : "delete";
}
