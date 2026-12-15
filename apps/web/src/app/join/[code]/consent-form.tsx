"use client";

import { TESTER_EMAIL_MAX } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { refuseInvitationAction } from "./actions";
import type { ConsentFormState } from "./form-state";

/** Accord du testeur : email facultatif (#96), puis « J'accepte » ou « Je refuse ». */
export function ConsentForm({
  inviteCode,
  acceptAction,
}: {
  inviteCode: string;
  /**
   * Action déjà liée, par le composant serveur. Un `.bind` fait ici, à chaque rendu, bloquerait la
   * réponse quand le formulaire part avant que la page soit interactive (réseau lent).
   */
  acceptAction: (previous: ConsentFormState, formData: FormData) => Promise<ConsentFormState>;
}) {
  const [state, formAction, pending] = useActionState(acceptAction, null);
  const error = state?.status === "invalidEmail" ? state.error : null;

  return (
    <div className="flex flex-col gap-4">
      {/* noValidate : l'erreur vient du serveur (même règle, même message). */}
      <form
        id="consent-accept"
        action={formAction}
        noValidate
        className="flex max-w-md flex-col gap-2"
      >
        <Label htmlFor="consent-email">{t("web.join.consent.email.label")}</Label>
        <Input
          id="consent-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={TESTER_EMAIL_MAX}
          defaultValue={state?.email ?? ""}
          key={state?.email ?? ""}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "consent-email-error consent-email-hint" : "consent-email-hint"}
        />
        {error ? (
          <p id="consent-email-error" role="alert" className="text-sm text-destructive-text">
            {t(`web.join.consent.email.errors.${error}`, { max: TESTER_EMAIL_MAX })}
          </p>
        ) : null}
        <p id="consent-email-hint" className="text-xs text-muted-foreground">
          {t("web.join.consent.email.hint")}
        </p>
      </form>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" form="consent-accept" disabled={pending}>
          {t("web.join.consent.accept")}
        </Button>
        <form action={refuseInvitationAction.bind(null, inviteCode)}>
          <Button type="submit" variant="outline" disabled={pending}>
            {t("web.join.consent.refuse")}
          </Button>
        </form>
      </div>
    </div>
  );
}
