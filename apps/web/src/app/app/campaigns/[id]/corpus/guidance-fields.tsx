"use client";

import {
  DEFAULT_GUIDANCE,
  GUIDANCE_LIMITS,
  GUIDANCE_TONES,
  QUESTION_KINDS,
  type GuidanceError,
  type GuidanceField,
  type GuidanceInput,
} from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/*
 * Réglages pour guider l'IA (#75), partagés par « Générer avec l'IA » et « Importer un fichier ».
 * Champs non contrôlés : `readGuidance` les relit dans le formulaire envoyé.
 */

export type GuidanceErrors = Partial<Record<GuidanceField, GuidanceError>>;

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const COUNTS = Array.from(
  { length: GUIDANCE_LIMITS.microTestsMax - GUIDANCE_LIMITS.microTestsMin + 1 },
  (_, i) => GUIDANCE_LIMITS.microTestsMin + i,
);

/** Les réglages saisis, tels quels : ils sont validés côté serveur (`core.parseGenerationGuidance`). */
export function readGuidance(form: FormData): GuidanceInput {
  const text = (name: string) => {
    const value = form.get(name);
    return typeof value === "string" ? value : "";
  };
  return {
    notes: text("notes"),
    microTestCount: text("microTestCount"),
    minutes: text("minutes"),
    questionTypes: form.getAll("questionTypes").filter((v) => typeof v === "string"),
    tone: text("tone"),
  };
}

function FieldError({ id, error }: { id: string; error: GuidanceError | undefined }) {
  if (!error) return null;
  return (
    <p id={id} className="text-sm text-destructive-text">
      {t(`web.generation.guidance.errors.${error}`, {
        max: GUIDANCE_LIMITS.notesMax,
        min: GUIDANCE_LIMITS.minutesMin,
        maxMinutes: GUIDANCE_LIMITS.minutesMax,
      })}
    </p>
  );
}

/** Consignes, nombre de micro-tests (`withCount`), durée, types de question et ton. */
export function GuidanceFields({
  errors,
  withCount,
  notesPlaceholder,
}: {
  errors: GuidanceErrors;
  /** L'import choisit seul le nombre de micro-tests, d'après le document. */
  withCount: boolean;
  notesPlaceholder: string;
}) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Label htmlFor="guidance-notes">
          {t("web.generation.guidance.notes.label")}
          <span className="font-normal text-muted-foreground">
            ({t("web.corpus.form.optional")})
          </span>
        </Label>
        <Textarea
          id="guidance-notes"
          name="notes"
          rows={3}
          maxLength={GUIDANCE_LIMITS.notesMax}
          placeholder={notesPlaceholder}
          aria-invalid={Boolean(errors.notes)}
          aria-describedby="guidance-notes-hint guidance-notes-error"
        />
        <FieldError id="guidance-notes-error" error={errors.notes} />
        <p id="guidance-notes-hint" className="text-xs text-muted-foreground">
          {t("web.generation.guidance.notes.hint")}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {withCount ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="guidance-count">{t("web.generation.guidance.count.label")}</Label>
            <select
              id="guidance-count"
              name="microTestCount"
              defaultValue="auto"
              className={SELECT_CLASS}
              aria-invalid={Boolean(errors.microTestCount)}
            >
              <option value="auto">
                {t("web.generation.guidance.count.auto", {
                  min: GUIDANCE_LIMITS.microTestsMin,
                  max: GUIDANCE_LIMITS.microTestsMax,
                })}
              </option>
              {COUNTS.map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
            <FieldError id="guidance-count-error" error={errors.microTestCount} />
          </div>
        ) : null}
        <div className="flex flex-col gap-2">
          <Label htmlFor="guidance-minutes">{t("web.generation.guidance.minutes.label")}</Label>
          <Input
            id="guidance-minutes"
            name="minutes"
            type="number"
            inputMode="numeric"
            min={GUIDANCE_LIMITS.minutesMin}
            max={GUIDANCE_LIMITS.minutesMax}
            defaultValue={DEFAULT_GUIDANCE.minutes}
            className="w-24"
            aria-invalid={Boolean(errors.minutes)}
            aria-describedby="guidance-minutes-error"
          />
          <FieldError id="guidance-minutes-error" error={errors.minutes} />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2" aria-describedby="guidance-types-error">
        <legend className="mb-2 text-sm font-medium">
          {t("web.generation.guidance.types.label")}
        </legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {QUESTION_KINDS.map((kind) => (
            <label key={kind} className="inline-flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="questionTypes"
                value={kind}
                defaultChecked
                className="size-4 accent-primary"
              />
              {t(`web.questionTypes.${kind}`)}
            </label>
          ))}
        </div>
        <FieldError id="guidance-types-error" error={errors.questionTypes} />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">
          {t("web.generation.guidance.tone.label")}
        </legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {GUIDANCE_TONES.map((tone) => (
            <label key={tone} className="inline-flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="tone"
                value={tone}
                defaultChecked={tone === DEFAULT_GUIDANCE.tone}
                className="size-4 accent-primary"
              />
              {t(`web.generation.guidance.tone.${tone}`)}
            </label>
          ))}
        </div>
        <FieldError id="guidance-tone-error" error={errors.tone} />
      </fieldset>
    </>
  );
}
