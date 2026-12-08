"use client";

import { RHYTHM_FIELDS, RHYTHM_LIMITS, type RhythmField, type RhythmInput } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveRhythmAction } from "../actions";
import type { RhythmFormState } from "./form-state";

/** Formulaire du rythme : délai entre deux micro-tests, relance 1, relance 2 (en heures). */
export function RhythmForm({
  campaignId,
  initial,
  disabled,
}: {
  campaignId: string;
  initial: RhythmInput;
  disabled: boolean;
}) {
  const [state, formAction, pending] = useActionState<RhythmFormState, FormData>(
    saveRhythmAction.bind(null, campaignId),
    null,
  );
  const errors = state?.status === "invalid" ? state.errors : {};
  const value = (field: RhythmField) =>
    state?.status === "invalid" ? state.values[field] : String(initial[field]);

  useEffect(() => {
    if (state?.status === "saved") toast.success(t("web.settings.saved"));
  }, [state]);

  return (
    // noValidate : les erreurs viennent du serveur (mêmes règles, mêmes messages).
    <form
      action={formAction}
      noValidate
      className="flex max-w-md flex-col gap-6"
      key={state?.status === "invalid" ? JSON.stringify(state.values) : "saved"}
    >
      {state?.status === "invalid" ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          {t("web.settings.errorSummary")}
        </p>
      ) : null}
      {state?.status === "notEditable" || state?.status === "notFound" ? (
        <p role="alert" className="text-sm text-destructive-text">
          {t(
            state.status === "notEditable"
              ? "web.settings.notEditable"
              : "web.campaign.actions.notFound",
          )}
        </p>
      ) : null}

      {RHYTHM_FIELDS.map((field) => {
        const id = `rhythm-${field}`;
        const hintId = `${id}-hint`;
        const errorId = `${id}-error`;
        const error = errors[field];
        return (
          <div key={field} className="flex flex-col gap-2">
            <Label htmlFor={id}>{t(`web.settings.fields.${field}.label`)}</Label>
            <Input
              id={id}
              name={field}
              type="number"
              inputMode="numeric"
              min={RHYTHM_LIMITS.hoursMin}
              max={RHYTHM_LIMITS.hoursMax}
              step={1}
              defaultValue={value(field)}
              disabled={disabled}
              className="w-32"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${errorId} ${hintId}` : hintId}
              aria-required
            />
            {error ? (
              <p id={errorId} className="text-sm text-destructive-text">
                {t(`web.settings.errors.${error}`, {
                  min: RHYTHM_LIMITS.hoursMin,
                  max: RHYTHM_LIMITS.hoursMax,
                })}
              </p>
            ) : null}
            <p id={hintId} className="text-xs text-muted-foreground">
              {t(`web.settings.fields.${field}.hint`)}
            </p>
          </div>
        );
      })}

      <p className="text-sm text-muted-foreground">{t("web.settings.appliesNext")}</p>
      <div>
        <Button type="submit" disabled={pending || disabled}>
          {pending ? t("web.settings.submitting") : t("web.settings.submit")}
        </Button>
      </div>
    </form>
  );
}
