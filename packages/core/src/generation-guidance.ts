import type { QuestionKind } from "./answers";
import { QUESTION_KINDS } from "./questions";

/*
 * Réglages de la génération du corpus par l'IA (#75) : ce que le porteur ajoute à la description
 * de son produit pour guider l'IA. Validés côté serveur avant l'appel, et repris dans le prompt.
 */

export const GUIDANCE_LIMITS = {
  notesMax: 2_000,
  microTestsMin: 2,
  microTestsMax: 6,
  minutesMin: 3,
  minutesMax: 15,
  minutesDefault: 5,
} as const;

export const GUIDANCE_TONES = ["tu", "vous"] as const;
export type GuidanceTone = (typeof GUIDANCE_TONES)[number];

export interface GenerationGuidance {
  /** Consignes libres du porteur (priorités, parcours, public…), ou `null`. */
  notes: string | null;
  /** Nombre exact de micro-tests, ou `null` : l'IA choisit entre les bornes. */
  microTestCount: number | null;
  /** Durée visée par micro-test, en minutes. */
  minutes: number;
  /** Types de question autorisés (au moins un, dans l'ordre de `QUESTION_KINDS`). */
  questionTypes: QuestionKind[];
  tone: GuidanceTone;
}

/** Sans réglage : l'IA choisit le nombre, 5 minutes, tous les types, tutoiement (comme le bot). */
export const DEFAULT_GUIDANCE: GenerationGuidance = {
  notes: null,
  microTestCount: null,
  minutes: GUIDANCE_LIMITS.minutesDefault,
  questionTypes: [...QUESTION_KINDS],
  tone: "tu",
};

export const GUIDANCE_FIELDS = [
  "notes",
  "microTestCount",
  "minutes",
  "questionTypes",
  "tone",
] as const;
export type GuidanceField = (typeof GUIDANCE_FIELDS)[number];
export type GuidanceError = "tooLong" | "notANumber" | "outOfRange" | "noType" | "invalid";

export type GuidanceParse =
  | { ok: true; value: GenerationGuidance }
  | { ok: false; errors: Partial<Record<GuidanceField, GuidanceError>> };

/** Entrée brute d'un formulaire : chaînes (champ absent = valeur par défaut), liste pour les types. */
export interface GuidanceInput {
  notes?: unknown;
  microTestCount?: unknown;
  minutes?: unknown;
  questionTypes?: unknown;
  tone?: unknown;
}

function parseInteger(raw: string, min: number, max: number): number | GuidanceError {
  if (!/^\d+$/.test(raw)) return "notANumber";
  const value = Number(raw);
  return value < min || value > max ? "outOfRange" : value;
}

/** Valide les réglages. Chaque champ absent ou vide prend sa valeur par défaut, sauf les types. */
export function parseGenerationGuidance(input: GuidanceInput): GuidanceParse {
  const errors: Partial<Record<GuidanceField, GuidanceError>> = {};
  const value: GenerationGuidance = { ...DEFAULT_GUIDANCE };

  if (input.notes !== undefined && input.notes !== null) {
    if (typeof input.notes !== "string") errors.notes = "invalid";
    else {
      const notes = input.notes.trim();
      if (notes.length > GUIDANCE_LIMITS.notesMax) errors.notes = "tooLong";
      else value.notes = notes === "" ? null : notes;
    }
  }

  const count = typeof input.microTestCount === "string" ? input.microTestCount.trim() : "";
  if (count !== "" && count !== "auto") {
    const parsed = parseInteger(
      count,
      GUIDANCE_LIMITS.microTestsMin,
      GUIDANCE_LIMITS.microTestsMax,
    );
    if (typeof parsed === "number") value.microTestCount = parsed;
    else errors.microTestCount = parsed;
  }

  const minutes = typeof input.minutes === "string" ? input.minutes.trim() : "";
  if (minutes !== "") {
    const parsed = parseInteger(minutes, GUIDANCE_LIMITS.minutesMin, GUIDANCE_LIMITS.minutesMax);
    if (typeof parsed === "number") value.minutes = parsed;
    else errors.minutes = parsed;
  }

  if (input.questionTypes !== undefined) {
    const raw = Array.isArray(input.questionTypes) ? input.questionTypes : [];
    const types = QUESTION_KINDS.filter((kind) => raw.includes(kind));
    if (types.length === 0) errors.questionTypes = "noType";
    else value.questionTypes = types;
  }

  if (input.tone !== undefined && input.tone !== "") {
    const tone = GUIDANCE_TONES.find((candidate) => candidate === input.tone);
    if (tone) value.tone = tone;
    else errors.tone = "invalid";
  }

  return Object.keys(errors).length === 0 ? { ok: true, value } : { ok: false, errors };
}
