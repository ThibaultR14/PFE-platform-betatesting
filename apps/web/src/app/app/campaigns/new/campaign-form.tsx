"use client";

import { CAMPAIGN_LIMITS, type CampaignField, type CampaignInputError } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import Link from "next/link";
import { useActionState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createCampaignAction } from "./actions";

const MAX_LENGTH: Partial<Record<CampaignField, number>> = {
  name: CAMPAIGN_LIMITS.nameMax,
  productDescription: CAMPAIGN_LIMITS.descriptionMax,
  productUrl: CAMPAIGN_LIMITS.urlMax,
  welcomeMessage: CAMPAIGN_LIMITS.welcomeMessageMax,
};

function errorMessage(field: CampaignField, error: CampaignInputError): string {
  return t(`web.campaignForm.errors.${error}`, {
    min: CAMPAIGN_LIMITS.descriptionMin,
    max: MAX_LENGTH[field] ?? "",
  });
}

interface FieldProps {
  field: CampaignField;
  optional?: boolean;
  error?: CampaignInputError;
  children: (props: {
    id: string;
    name: CampaignField;
    "aria-invalid": boolean;
    "aria-describedby": string;
    "aria-required"?: boolean;
  }) => React.ReactNode;
}

/** Un champ du formulaire : libellé, aide, erreur, reliés au contrôle pour les lecteurs d'écran. */
function Field({ field, optional, error, children }: FieldProps) {
  const id = `campaign-${field}`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        {t(`web.campaignForm.fields.${field}.label`)}
        {optional ? (
          <span className="font-normal text-muted-foreground">
            ({t("web.campaignForm.optional")})
          </span>
        ) : null}
      </Label>
      {children({
        id,
        name: field,
        "aria-invalid": Boolean(error),
        "aria-describedby": error ? `${errorId} ${hintId}` : hintId,
        "aria-required": optional ? undefined : true,
      })}
      {error ? (
        <p id={errorId} className="text-sm text-destructive-text">
          {errorMessage(field, error)}
        </p>
      ) : null}
      <p id={hintId} className="text-xs text-muted-foreground">
        {t(`web.campaignForm.fields.${field}.hint`)}
      </p>
    </div>
  );
}

export function CampaignForm({ today }: { today: string }) {
  const [state, formAction, pending] = useActionState(createCampaignAction, null);
  const errors = state?.errors ?? {};
  const value = (field: CampaignField): ComponentProps<"input">["defaultValue"] =>
    state?.values[field] ?? "";

  return (
    // noValidate : les erreurs viennent du serveur (mêmes règles, mêmes messages).
    // `key` remet les champs aux valeurs renvoyées après chaque essai.
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-6"
      key={JSON.stringify(state)}
    >
      {Object.keys(errors).length > 0 ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          {t("web.campaignForm.errorSummary")}
        </p>
      ) : null}

      <Field field="name" error={errors.name}>
        {(props) => (
          <Input {...props} defaultValue={value("name")} maxLength={CAMPAIGN_LIMITS.nameMax} />
        )}
      </Field>

      <Field field="productDescription" error={errors.productDescription}>
        {(props) => (
          <Textarea
            {...props}
            defaultValue={value("productDescription")}
            maxLength={CAMPAIGN_LIMITS.descriptionMax}
            rows={6}
          />
        )}
      </Field>

      <Field field="productUrl" optional error={errors.productUrl}>
        {(props) => (
          <Input
            {...props}
            type="url"
            inputMode="url"
            placeholder="https://"
            defaultValue={value("productUrl")}
            maxLength={CAMPAIGN_LIMITS.urlMax}
          />
        )}
      </Field>

      <Field field="deadline" optional error={errors.deadline}>
        {(props) => (
          <Input
            {...props}
            type="date"
            min={today}
            defaultValue={value("deadline")}
            className="w-fit"
          />
        )}
      </Field>

      <Field field="welcomeMessage" optional error={errors.welcomeMessage}>
        {(props) => (
          <Textarea
            {...props}
            defaultValue={value("welcomeMessage")}
            maxLength={CAMPAIGN_LIMITS.welcomeMessageMax}
            rows={3}
          />
        )}
      </Field>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? t("web.campaignForm.submitting") : t("web.campaignForm.submit")}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/app/campaigns">{t("web.campaignForm.cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
