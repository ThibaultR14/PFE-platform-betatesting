"use client";

import {
  QUESTION_KINDS,
  QUESTION_LIMITS,
  hasOptions,
  type QuestionInputError,
  type QuestionKind,
} from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { PlusIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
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
import { saveQuestionAction } from "./actions";
import type { QuestionFormState } from "./form-state";

export interface EditableQuestion {
  id: string;
  type: QuestionKind;
  prompt: string;
  options: string[] | null;
  required: boolean;
  answerCount: number;
}

const PARAMS = {
  min: QUESTION_LIMITS.optionsMin,
  max: QUESTION_LIMITS.optionsMax,
  optionMax: QUESTION_LIMITS.optionMax,
};

function errorMessage(error: QuestionInputError, field: "type" | "prompt" | "options"): string {
  const max = field === "prompt" ? QUESTION_LIMITS.promptMax : QUESTION_LIMITS.optionsMax;
  return t(`web.questions.form.errors.${error}`, { ...PARAMS, max });
}

const isKind = (value: string): value is QuestionKind =>
  (QUESTION_KINDS as readonly string[]).includes(value);

/** Liste de choix éditable : un champ par choix, ajout et retrait. */
function OptionsEditor({ initial, error }: { initial: string[]; error?: QuestionInputError }) {
  // Chaque champ garde sa clé (son contenu n'est pas contrôlé) ; le compteur donne la suivante.
  const [{ options }, setState] = useState(() => {
    const values =
      initial.length >= QUESTION_LIMITS.optionsMin ? initial : [...initial, "", ""].slice(0, 2);
    return { options: values.map((value, key) => ({ key, value })), next: values.length };
  });
  const remove = (key: number) =>
    setState((state) => ({ ...state, options: state.options.filter((o) => o.key !== key) }));
  const add = () =>
    setState((state) => ({
      options: [...state.options, { key: state.next, value: "" }],
      next: state.next + 1,
    }));
  const errorId = "question-options-error";
  const hintId = "question-options-hint";

  return (
    <fieldset
      className="flex flex-col gap-2"
      aria-describedby={error ? `${errorId} ${hintId}` : hintId}
    >
      <legend className="mb-2 text-sm font-medium">
        {t("web.questions.form.fields.options.label")}
      </legend>
      <ol className="flex flex-col gap-2">
        {options.map((option, index) => (
          <li key={option.key} className="flex items-center gap-2">
            <Input
              name="options"
              aria-label={t("web.questions.form.fields.options.item", { position: index + 1 })}
              aria-invalid={Boolean(error)}
              defaultValue={option.value}
              maxLength={QUESTION_LIMITS.optionMax}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("web.questions.form.fields.options.remove", { position: index + 1 })}
              disabled={options.length <= QUESTION_LIMITS.optionsMin}
              onClick={() => remove(option.key)}
            >
              <XIcon aria-hidden />
            </Button>
          </li>
        ))}
      </ol>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="self-start"
        disabled={options.length >= QUESTION_LIMITS.optionsMax}
        onClick={add}
      >
        <PlusIcon aria-hidden />
        {t("web.questions.form.fields.options.add")}
      </Button>
      {error ? (
        <p id={errorId} className="text-sm text-destructive-text">
          {errorMessage(error, "options")}
        </p>
      ) : null}
      <p id={hintId} className="text-xs text-muted-foreground">
        {t("web.questions.form.fields.options.hint", PARAMS)}
      </p>
    </fieldset>
  );
}

function QuestionForm({
  campaignId,
  microTestId,
  question,
  onDone,
}: {
  campaignId: string;
  microTestId: string;
  question?: EditableQuestion;
  onDone: () => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<QuestionFormState, FormData>(
    saveQuestionAction.bind(null, campaignId, microTestId, question?.id ?? null),
    null,
  );

  useEffect(() => {
    if (state?.status === "saved") {
      toast.success(t(question ? "web.questions.toasts.saved" : "web.questions.toasts.added"));
      onDone();
    } else if (state?.status === "notFound") {
      toast.error(t("web.questions.toasts.notFound"));
      router.refresh();
      onDone();
    }
  }, [state, question, onDone, router]);

  const invalid = state?.status === "invalid" ? state : null;
  const initialType =
    invalid && isKind(invalid.values.type) ? invalid.values.type : (question?.type ?? "TEXT");
  const [type, setType] = useState<QuestionKind>(initialType);
  const typeLocked = (question?.answerCount ?? 0) > 0;
  const errors = invalid?.errors ?? {};

  const promptId = "question-prompt";
  const describe = (id: string, error?: QuestionInputError) =>
    [error ? `${id}-error` : null, `${id}-hint`].filter(Boolean).join(" ");

  return (
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-5"
      key={JSON.stringify(invalid)}
    >
      {state?.status === "typeLocked" ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          {t("web.questions.form.errors.typeLocked")}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor="question-type">{t("web.questions.form.fields.type.label")}</Label>
        <select
          id="question-type"
          name={typeLocked ? undefined : "type"}
          value={type}
          disabled={typeLocked}
          onChange={(event) => isKind(event.target.value) && setType(event.target.value)}
          aria-invalid={Boolean(errors.type)}
          aria-describedby={typeLocked ? "question-type-locked" : undefined}
          className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
        >
          {QUESTION_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`web.questionTypes.${kind}`)}
            </option>
          ))}
        </select>
        {/* Un champ désactivé n'est pas envoyé : le type verrouillé part dans un champ caché. */}
        {typeLocked ? <input type="hidden" name="type" value={type} /> : null}
        {typeLocked ? (
          <p id="question-type-locked" className="text-xs text-muted-foreground">
            {t("web.questions.form.typeLocked")}
          </p>
        ) : null}
        {errors.type ? (
          <p className="text-sm text-destructive-text">{errorMessage(errors.type, "type")}</p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={promptId}>{t("web.questions.form.fields.prompt.label")}</Label>
        <Textarea
          id={promptId}
          name="prompt"
          rows={3}
          aria-required
          aria-invalid={Boolean(errors.prompt)}
          aria-describedby={describe(promptId, errors.prompt)}
          defaultValue={invalid?.values.prompt ?? question?.prompt ?? ""}
          maxLength={QUESTION_LIMITS.promptMax}
        />
        {errors.prompt ? (
          <p id={`${promptId}-error`} className="text-sm text-destructive-text">
            {errorMessage(errors.prompt, "prompt")}
          </p>
        ) : null}
        <p id={`${promptId}-hint`} className="text-xs text-muted-foreground">
          {t("web.questions.form.fields.prompt.hint", { max: QUESTION_LIMITS.promptMax })}
        </p>
      </div>

      {hasOptions(type) ? (
        <OptionsEditor
          initial={invalid?.values.options ?? question?.options ?? []}
          error={errors.options}
        />
      ) : null}

      <div className="flex items-start gap-2">
        <input
          id="question-required"
          name="required"
          type="checkbox"
          defaultChecked={invalid ? invalid.values.required : (question?.required ?? true)}
          aria-describedby="question-required-hint"
          className="mt-0.5 size-4 accent-primary"
        />
        <div className="flex flex-col gap-0.5">
          <Label htmlFor="question-required">{t("web.questions.form.fields.required.label")}</Label>
          <p id="question-required-hint" className="text-xs text-muted-foreground">
            {t("web.questions.form.fields.required.hint")}
          </p>
        </div>
      </div>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {t("web.questions.form.cancel")}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {pending
            ? t("web.questions.form.submitting")
            : t(question ? "web.questions.form.submitEdit" : "web.questions.form.submitAdd")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Fenêtre d'ajout (sans `question`) ou de modification d'une question. */
export function QuestionDialog({
  campaignId,
  microTestId,
  question,
  trigger,
}: {
  campaignId: string;
  microTestId: string;
  question?: EditableQuestion;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t(question ? "web.questions.form.editTitle" : "web.questions.form.addTitle")}
          </DialogTitle>
          <DialogDescription>{t("web.questions.form.description")}</DialogDescription>
        </DialogHeader>
        {/* Monté à chaque ouverture : formulaire et état de l'action repartent de zéro. */}
        {open ? (
          <QuestionForm
            campaignId={campaignId}
            microTestId={microTestId}
            question={question}
            onDone={close}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
