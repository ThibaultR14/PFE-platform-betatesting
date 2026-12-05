/**
 * Rythme d'une campagne (SPEC) : délai entre deux micro-tests, puis relance 1 et relance 2 en cas
 * de silence (au-delà, le testeur passe « inactif »). Tout est en heures entières.
 */

export const RHYTHM_LIMITS = {
  /** 1 heure à 30 jours. */
  hoursMin: 1,
  hoursMax: 720,
} as const;

/** Valeurs par défaut (schéma Prisma) : 48 h entre deux micro-tests, relances à 24 h et 72 h. */
export const RHYTHM_DEFAULTS = {
  cadenceHours: 48,
  reminder1Hours: 24,
  reminder2Hours: 72,
} as const;

export const RHYTHM_FIELDS = ["cadenceHours", "reminder1Hours", "reminder2Hours"] as const;
export type RhythmField = (typeof RHYTHM_FIELDS)[number];

export type RhythmInput = Record<RhythmField, number>;

export type RhythmInputError = "required" | "notANumber" | "outOfRange" | "notAfterReminder1";

export type RhythmFieldErrors = Partial<Record<RhythmField, RhythmInputError>>;

export type ParsedRhythmInput =
  { ok: true; value: RhythmInput } | { ok: false; errors: RhythmFieldErrors };

function hours(value: unknown): number | RhythmInputError {
  const text = typeof value === "string" ? value.trim() : "";
  if (text === "") return "required";
  if (!/^\d+$/.test(text)) return "notANumber";
  const n = Number(text);
  return n < RHYTHM_LIMITS.hoursMin || n > RHYTHM_LIMITS.hoursMax ? "outOfRange" : n;
}

/** Lit le formulaire de rythme (valeurs de `FormData.get`). La relance 2 vient après la 1. */
export function parseRhythmInput(raw: Partial<Record<RhythmField, unknown>>): ParsedRhythmInput {
  const errors: RhythmFieldErrors = {};
  const values: Partial<RhythmInput> = {};
  for (const field of RHYTHM_FIELDS) {
    const result = hours(raw[field]);
    if (typeof result === "number") values[field] = result;
    else errors[field] = result;
  }
  const { cadenceHours, reminder1Hours, reminder2Hours } = values;
  if (
    reminder1Hours !== undefined &&
    reminder2Hours !== undefined &&
    reminder2Hours <= reminder1Hours
  ) {
    errors.reminder2Hours = "notAfterReminder1";
  }
  if (
    Object.keys(errors).length > 0 ||
    cadenceHours === undefined ||
    reminder1Hours === undefined ||
    reminder2Hours === undefined
  ) {
    return { ok: false, errors };
  }
  return { ok: true, value: { cadenceHours, reminder1Hours, reminder2Hours } };
}
