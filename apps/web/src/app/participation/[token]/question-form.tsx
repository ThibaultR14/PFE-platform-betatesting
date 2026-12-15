"use client";

import { participationPath, TESTER_QUESTION_MAX } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { QuestionFormState } from "./actions";

/** Question au porteur : elle arrive dans sa boîte de réception. */
export function QuestionForm({
  token,
  action,
}: {
  token: string;
  /**
   * Action déjà liée, par le composant serveur. Un `.bind` fait ici, à chaque rendu, bloquerait la
   * réponse quand le formulaire part avant que la page soit interactive (réseau lent).
   */
  action: (previous: QuestionFormState, formData: FormData) => Promise<QuestionFormState>;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const error = state?.error;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-2">
      <Label htmlFor="question">{t("web.participation.question.label")}</Label>
      <Textarea
        id="question"
        name="question"
        rows={4}
        defaultValue={state?.value ?? ""}
        key={state?.value ?? ""}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "question-error question-hint" : "question-hint"}
      />
      {error ? (
        <p id="question-error" role="alert" className="text-sm text-destructive-text">
          {t(`web.participation.question.errors.${error}`, { max: TESTER_QUESTION_MAX })}
        </p>
      ) : null}
      <p id="question-hint" className="text-xs text-muted-foreground">
        {t("web.participation.question.hint", { max: TESTER_QUESTION_MAX })}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="lg" disabled={pending}>
          {pending
            ? t("web.participation.question.submitting")
            : t("web.participation.question.submit")}
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href={participationPath(token)}>{t("web.participation.confirm.cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
