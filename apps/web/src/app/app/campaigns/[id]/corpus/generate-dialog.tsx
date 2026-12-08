"use client";

import {
  DEFAULT_GUIDANCE,
  GUIDANCE_LIMITS,
  GUIDANCE_TONES,
  QUESTION_KINDS,
  type GuidanceError,
  type GuidanceField,
  type Plan,
} from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ChevronRightIcon, Loader2Icon, SparklesIcon } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { QuotaReached } from "@/components/quota";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { generateCorpusAction } from "./actions";

type ErrorKey =
  "invalidOutput" | "refused" | "unavailable" | "notEmpty" | "notFound" | "quotaReached";
type FieldErrors = Partial<Record<GuidanceField, GuidanceError>>;

const SELECT_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const COUNTS = Array.from(
  { length: GUIDANCE_LIMITS.microTestsMax - GUIDANCE_LIMITS.microTestsMin + 1 },
  (_, i) => GUIDANCE_LIMITS.microTestsMin + i,
);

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

/**
 * « Générer avec l'IA » : la description du produit, et les réglages du porteur pour guider
 * l'IA (consignes, nombre de micro-tests, durée, types de question, ton). Revalidés côté serveur.
 */
export function GenerateDialog({
  campaignId,
  productDescription,
  plan,
}: {
  campaignId: string;
  productDescription: string;
  plan: Plan;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" ? value : "";
    };
    const guidance = {
      notes: text("notes"),
      microTestCount: text("microTestCount"),
      minutes: text("minutes"),
      questionTypes: form.getAll("questionTypes").filter((v) => typeof v === "string"),
      tone: text("tone"),
    };
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await generateCorpusAction(campaignId, guidance);
      if (result.status === "generated") {
        setOpen(false);
        toast.success(t("web.generation.done", { count: result.microTestCount }));
      } else if (result.status === "invalid") {
        setFieldErrors(result.errors);
      } else {
        setError(result.reason);
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setError(null);
          setFieldErrors({});
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <SparklesIcon aria-hidden />
          {t("web.generation.open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("web.generation.title")}</DialogTitle>
          <DialogDescription>{t("web.generation.description")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={generate} noValidate className="flex flex-col gap-5">
          <details className="group text-sm">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium select-none [&::-webkit-details-marker]:hidden">
              <ChevronRightIcon
                aria-hidden
                className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none"
              />
              {t("web.generation.source")}
            </summary>
            <blockquote className="mt-2 max-h-40 overflow-y-auto rounded-lg border bg-card px-3 py-2 whitespace-pre-line text-muted-foreground">
              {productDescription}
            </blockquote>
            <p className="mt-1 text-xs text-muted-foreground">{t("web.generation.editHint")}</p>
          </details>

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
              rows={4}
              maxLength={GUIDANCE_LIMITS.notesMax}
              placeholder={t("web.generation.guidance.notes.placeholder")}
              aria-invalid={Boolean(fieldErrors.notes)}
              aria-describedby="guidance-notes-hint guidance-notes-error"
            />
            <FieldError id="guidance-notes-error" error={fieldErrors.notes} />
            <p id="guidance-notes-hint" className="text-xs text-muted-foreground">
              {t("web.generation.guidance.notes.hint")}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="guidance-count">{t("web.generation.guidance.count.label")}</Label>
              <select
                id="guidance-count"
                name="microTestCount"
                defaultValue="auto"
                className={SELECT_CLASS}
                aria-invalid={Boolean(fieldErrors.microTestCount)}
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
              <FieldError id="guidance-count-error" error={fieldErrors.microTestCount} />
            </div>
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
                aria-invalid={Boolean(fieldErrors.minutes)}
                aria-describedby="guidance-minutes-error"
              />
              <FieldError id="guidance-minutes-error" error={fieldErrors.minutes} />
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
            <FieldError id="guidance-types-error" error={fieldErrors.questionTypes} />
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
            <FieldError id="guidance-tone-error" error={fieldErrors.tone} />
          </fieldset>

          {error === "quotaReached" ? (
            <QuotaReached kind="aiGenerationsPerMonth" plan={plan} />
          ) : error ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
            >
              {t(`web.generation.errors.${error}`)}
            </p>
          ) : null}
          <p className="text-sm" aria-live="polite">
            {pending ? (
              <span className="inline-flex items-center gap-2">
                <Loader2Icon aria-hidden className="size-4 animate-spin" />
                {t("web.generation.pending")}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("web.generation.duration")}</span>
            )}
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("web.generation.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {t("web.generation.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
