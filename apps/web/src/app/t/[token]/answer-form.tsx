"use client";

import { TEXT_ANSWER_MAX, type AnswerValue } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { PageQuestion } from "@/server/tester-page";
import type { WebAnswersState } from "./actions";
import { Done, ParticipationLink } from "./messages";

function formatValue(value: AnswerValue) {
  if (value === null) return t("web.testerPage.skipped");
  if (typeof value === "boolean") return value ? t("web.testerPage.yes") : t("web.testerPage.no");
  return Array.isArray(value) ? value.join(", ") : String(value);
}

/** Choix sous forme de grandes zones cliquables (mobile d'abord). */
function Choice({
  name,
  value,
  label,
  type,
}: {
  name: string;
  value: string;
  label: string;
  type: "radio" | "checkbox";
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 has-checked:border-primary has-checked:bg-primary/5">
      <input type={type} name={name} value={value} className="size-4 accent-primary" />
      <span>{label}</span>
    </label>
  );
}

function Field({ question }: { question: PageQuestion }) {
  const name = `q:${question.id}`;
  switch (question.type) {
    case "TEXT":
      return (
        <Textarea name={name} rows={4} maxLength={TEXT_ANSWER_MAX} aria-label={question.prompt} />
      );
    case "RATING":
      return (
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border text-lg font-medium has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input type="radio" name={name} value={String(n)} className="sr-only" />
              {n}
            </label>
          ))}
        </div>
      );
    case "YESNO":
      return (
        <div className="grid grid-cols-2 gap-2">
          <Choice type="radio" name={name} value="yes" label={t("web.testerPage.yes")} />
          <Choice type="radio" name={name} value="no" label={t("web.testerPage.no")} />
        </div>
      );
    case "SINGLE":
    case "MULTI":
      return (
        <div className="flex flex-col gap-2">
          {question.options.map((option, i) => (
            <Choice
              key={option}
              type={question.type === "SINGLE" ? "radio" : "checkbox"}
              name={name}
              value={String(i)}
              label={option}
            />
          ))}
        </div>
      );
  }
}

/** Le micro-test à remplir : questions déjà répondues en lecture seule, les autres à remplir. */
export function AnswerForm({
  action,
  questions,
  participationToken,
}: {
  /**
   * Action déjà liée, par le composant serveur. Un `.bind` fait ici, à chaque rendu, bloquerait la
   * réponse quand le formulaire part avant que la page soit interactive (réseau lent).
   */
  action: (previous: WebAnswersState, formData: FormData) => Promise<WebAnswersState>;
  questions: PageQuestion[];
  /** Testeur par email (#107) : lien vers ses options, sous le formulaire. */
  participationToken: string | null;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(action, null);
  const errors = state?.status === "errors" ? state.errors : {};

  // Micro-test modifié pendant la saisie : on recharge les questions à jour. Lien devenu invalide,
  // testeur désinscrit, micro-test déjà terminé : on recharge la page, qui affiche le bon message.
  useEffect(() => {
    if (state && state.status !== "errors" && state.status !== "completed") router.refresh();
  }, [state, router]);

  if (state?.status === "completed") {
    return <Done {...state} />;
  }
  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      {state?.status === "errors" ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          {t("web.testerPage.errorSummary")}
        </p>
      ) : null}
      {state?.status === "stale" ? (
        <p
          role="alert"
          className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm"
        >
          {t("web.testerPage.stale")}
        </p>
      ) : null}

      <ol className="flex flex-col gap-6">
        {questions.map((q, i) => {
          const error = errors[q.id];
          const id = `question-${q.id}`;
          return (
            <li key={q.id} data-testid="web-question">
              <fieldset
                aria-describedby={error ? `${id}-error` : undefined}
                className="flex flex-col gap-3"
              >
                <legend className="mb-1 flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">
                    {i + 1}.{" "}
                    {q.required ? t("web.testerPage.required") : t("web.testerPage.optional")}
                    {q.type === "RATING" ? ` · ${t("web.testerPage.ratingScale")}` : null}
                  </span>
                  <span className="font-medium">{q.prompt}</span>
                </legend>
                {q.answered ? (
                  <p
                    className="rounded-lg bg-muted/60 px-3 py-2 text-sm"
                    data-testid="already-answered"
                  >
                    {t("web.testerPage.alreadyAnswered", { value: formatValue(q.answered.value) })}
                  </p>
                ) : (
                  <>
                    <input type="hidden" name={`v:${q.id}`} value={q.version} />
                    <Field question={q} />
                  </>
                )}
                {error ? (
                  <p id={`${id}-error`} className="text-sm text-destructive-text">
                    {t(`web.testerPage.errors.${error}`, { max: TEXT_ANSWER_MAX })}
                  </p>
                ) : null}
              </fieldset>
            </li>
          );
        })}
      </ol>

      <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-fit">
        {pending ? t("web.testerPage.submitting") : t("web.testerPage.submit")}
      </Button>
      {participationToken ? <ParticipationLink token={participationToken} /> : null}
    </form>
  );
}
