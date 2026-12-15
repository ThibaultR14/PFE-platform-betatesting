"use client";

import { TESTER_EMAIL_MAX, TESTER_NAME_MAX } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EmailSignupFormState } from "./form-state";

/** « Continuer par email » (#107) : un nom, une adresse, puis le mail de confirmation. */
export function EmailSignupForm({
  action,
}: {
  /**
   * Action déjà liée, par le composant serveur. Un `.bind` fait ici, à chaque rendu, bloquerait la
   * réponse quand le formulaire part avant que la page soit interactive (réseau lent).
   */
  action: (previous: EmailSignupFormState, formData: FormData) => Promise<EmailSignupFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const nameError = state?.errors.name;
  const emailError = state?.errors.email;

  return (
    // noValidate : les erreurs viennent du serveur (mêmes règles, mêmes messages). La clé des champs
    // remet la valeur tapée après une erreur, React vidant le formulaire à la fin de l'action.
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="signup-name">{t("web.join.channels.email.name")}</Label>
        <Input
          id="signup-name"
          name="name"
          autoComplete="given-name"
          defaultValue={state?.name ?? ""}
          key={state?.name ?? ""}
          aria-invalid={Boolean(nameError)}
          aria-describedby={nameError ? "signup-name-error signup-name-hint" : "signup-name-hint"}
        />
        {nameError ? (
          <p id="signup-name-error" role="alert" className="text-sm text-destructive-text">
            {t(`web.join.channels.email.errors.name.${nameError}`, { max: TESTER_NAME_MAX })}
          </p>
        ) : null}
        <p id="signup-name-hint" className="text-xs text-muted-foreground">
          {t("web.join.channels.email.nameHint")}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="signup-email">{t("web.join.channels.email.email")}</Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          defaultValue={state?.email ?? ""}
          key={state?.email ?? ""}
          aria-invalid={Boolean(emailError)}
          aria-describedby={
            emailError ? "signup-email-error signup-email-hint" : "signup-email-hint"
          }
        />
        {emailError ? (
          <p id="signup-email-error" role="alert" className="text-sm text-destructive-text">
            {t(`web.join.channels.email.errors.email.${emailError}`, { max: TESTER_EMAIL_MAX })}
          </p>
        ) : null}
        <p id="signup-email-hint" className="text-xs text-muted-foreground">
          {t("web.join.channels.email.emailHint")}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("web.join.channels.email.data")}{" "}
        <Link
          href="/confidentialite"
          className="text-primary-text underline-offset-4 hover:underline"
        >
          {t("web.join.consent.privacy")}
        </Link>
      </p>
      <Button type="submit" size="lg" disabled={pending} className="w-fit">
        {pending ? t("web.join.channels.email.submitting") : t("web.join.channels.email.submit")}
      </Button>
    </form>
  );
}
