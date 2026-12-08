"use client";

import {
  MICROTEST_DRAFT_LIMITS,
  MICROTEST_LIMITS,
  QUESTION_KINDS,
  QUESTION_LIMITS,
  hasOptions,
  type MicroTestDraftErrors,
  type MicroTestField,
  type MicroTestInputError,
  type Plan,
  type QuestionInputError,
  type QuestionKind,
} from "@microbeta/core";
import {
  BANK_CATEGORIES,
  MICROTEST_STARTERS,
  QUESTION_BANK,
  t,
  type StarterQuestion,
} from "@microbeta/i18n";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  LibraryIcon,
  Loader2Icon,
  PlusIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { QuotaReached } from "@/components/quota";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { QuestionTypeLabel } from "../[microTestId]/question-type";
import {
  createMicroTestAction,
  generateMicroTestAction,
  type GenerateMicroTestResult,
} from "../actions";
import { GuidanceFields, readGuidance, type GuidanceErrors } from "../guidance-fields";

/*
 * Page de création d'un micro-test (#82) : le brouillon (micro-test et questions) vit dans le
 * navigateur jusqu'à « Créer le micro-test », qui envoie tout d'un coup. Le serveur revalide.
 */

interface DraftOption {
  key: number;
  value: string;
}

interface DraftQuestion {
  key: number;
  type: QuestionKind;
  prompt: string;
  options: DraftOption[];
  required: boolean;
}

const SELECT_CLASS =
  "h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const QUESTION_PARAMS = {
  min: QUESTION_LIMITS.optionsMin,
  optionMax: QUESTION_LIMITS.optionMax,
};

// Les clés React des questions et des choix : un compteur partagé, jamais réutilisé.
let lastKey = 0;
const nextKey = () => ++lastKey;

function newQuestion(type: QuestionKind, from?: StarterQuestion): DraftQuestion {
  const options = from?.options ? [...from.options] : hasOptions(type) ? ["", ""] : [];
  return {
    key: nextKey(),
    type,
    prompt: from?.prompt ?? "",
    options: options.map((value) => ({ key: nextKey(), value })),
    // Un texte libre est facultatif par défaut : le testeur peut le passer.
    required: from?.required ?? type !== "TEXT",
  };
}

function microTestError(field: MicroTestField, code: MicroTestInputError): string {
  if (field === "estimatedMinutes") {
    return t(`web.corpus.form.errors.${code}`, {
      min: MICROTEST_LIMITS.minutesMin,
      max: MICROTEST_LIMITS.minutesMax,
    });
  }
  const max = field === "title" ? MICROTEST_LIMITS.titleMax : MICROTEST_LIMITS.instructionsMax;
  return t(`web.corpus.form.errors.${code}`, { max });
}

function questionError(field: "type" | "prompt" | "options", code: QuestionInputError): string {
  const max = field === "prompt" ? QUESTION_LIMITS.promptMax : QUESTION_LIMITS.optionsMax;
  return t(`web.questions.form.errors.${code}`, { ...QUESTION_PARAMS, max });
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p id={id} className="text-sm text-destructive-text">
      {message}
    </p>
  ) : null;
}

/** Une question du brouillon : format, énoncé, choix, « obligatoire », déplacer, retirer. */
function QuestionEditor({
  question,
  position,
  count,
  errors,
  onChange,
  onMove,
  onRemove,
}: {
  question: DraftQuestion;
  position: number;
  count: number;
  errors: MicroTestDraftErrors["questions"][number] | undefined;
  onChange: (next: DraftQuestion) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const id = `question-${question.key}`;
  const number = position + 1;
  // Un type à choix en demande au moins deux : on complète avec des choix vides.
  const setType = (type: QuestionKind) => {
    const missing = hasOptions(type)
      ? Math.max(0, QUESTION_LIMITS.optionsMin - question.options.length)
      : 0;
    const added = Array.from({ length: missing }, () => ({ key: nextKey(), value: "" }));
    onChange({ ...question, type, options: [...question.options, ...added] });
  };
  const setOption = (key: number, value: string) =>
    onChange({
      ...question,
      options: question.options.map((o) => (o.key === key ? { ...o, value } : o)),
    });

  return (
    <li data-testid="draft-question">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-medium">
              {t("web.microTestNew.questions.number", { position: number })}
            </h3>
            <label className="sr-only" htmlFor={`${id}-type`}>
              {t("web.questions.form.fields.type.label")}
            </label>
            <select
              id={`${id}-type`}
              value={question.type}
              onChange={(event) => setType(event.target.value as QuestionKind)}
              className={SELECT_CLASS}
            >
              {QUESTION_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`web.questionTypes.${kind}`)}
                </option>
              ))}
            </select>
            <div className="ml-auto flex gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={position === 0}
                onClick={() => onMove(-1)}
                aria-label={t("web.microTestNew.questions.moveUp", { position: number })}
              >
                <ArrowUpIcon aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={position === count - 1}
                onClick={() => onMove(1)}
                aria-label={t("web.microTestNew.questions.moveDown", { position: number })}
              >
                <ArrowDownIcon aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onRemove}
                aria-label={t("web.microTestNew.questions.remove", { position: number })}
                className="text-muted-foreground hover:text-destructive-text"
              >
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-prompt`}>{t("web.questions.form.fields.prompt.label")}</Label>
            <Textarea
              id={`${id}-prompt`}
              rows={2}
              value={question.prompt}
              maxLength={QUESTION_LIMITS.promptMax}
              onChange={(event) => onChange({ ...question, prompt: event.target.value })}
              aria-invalid={Boolean(errors?.prompt)}
              aria-describedby={`${id}-prompt-error`}
            />
            <FieldError
              id={`${id}-prompt-error`}
              message={errors?.prompt ? questionError("prompt", errors.prompt) : null}
            />
          </div>

          {hasOptions(question.type) ? (
            <fieldset className="flex flex-col gap-2" aria-describedby={`${id}-options-error`}>
              <legend className="mb-2 text-sm font-medium">
                {t("web.questions.form.fields.options.label")}
              </legend>
              <ul className="flex flex-col gap-2">
                {question.options.map((option, index) => (
                  <li key={option.key} className="flex items-center gap-2">
                    <Input
                      value={option.value}
                      maxLength={QUESTION_LIMITS.optionMax}
                      onChange={(event) => setOption(option.key, event.target.value)}
                      aria-label={t("web.questions.form.fields.options.item", {
                        position: index + 1,
                      })}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={question.options.length <= QUESTION_LIMITS.optionsMin}
                      onClick={() =>
                        onChange({
                          ...question,
                          options: question.options.filter((o) => o.key !== option.key),
                        })
                      }
                      aria-label={t("web.questions.form.fields.options.remove", {
                        position: index + 1,
                      })}
                    >
                      <XIcon aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
              {question.options.length < QUESTION_LIMITS.optionsMax ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="self-start"
                  onClick={() =>
                    onChange({
                      ...question,
                      options: [...question.options, { key: nextKey(), value: "" }],
                    })
                  }
                >
                  <PlusIcon aria-hidden />
                  {t("web.questions.form.fields.options.add")}
                </Button>
              ) : null}
              <FieldError
                id={`${id}-options-error`}
                message={errors?.options ? questionError("options", errors.options) : null}
              />
            </fieldset>
          ) : null}

          <label className="inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={question.required}
              onChange={(event) => onChange({ ...question, required: event.target.checked })}
              className="size-4 accent-primary"
            />
            {t("web.questions.form.fields.required.label")}
          </label>
        </CardContent>
      </Card>
    </li>
  );
}

/** « Depuis la banque » : une question type copiée dans le brouillon. */
function BankPicker({ onPick }: { onPick: (question: StarterQuestion) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm">
          <LibraryIcon aria-hidden />
          {t("web.microTestNew.questions.fromBank")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("web.questionBank.title")}</DialogTitle>
          <DialogDescription>{t("web.microTestNew.questions.bankDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          {BANK_CATEGORIES.map((category) => (
            <section key={category} className="flex flex-col gap-2">
              <h3 className="text-sm font-medium">
                {t(`web.questionBank.categories.${category}`)}
              </h3>
              <ul className="flex flex-col gap-2">
                {QUESTION_BANK.filter((q) => q.category === category).map((q) => (
                  <li
                    key={q.id}
                    className="flex items-start justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
                  >
                    <span className="flex flex-col gap-1">
                      <span>{q.prompt}</span>
                      <span className="text-xs text-muted-foreground">
                        <QuestionTypeLabel type={q.type} />
                      </span>
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={t("web.questionBank.insertLabel", { prompt: q.prompt })}
                      onClick={() => {
                        onPick(q);
                        setOpen(false);
                      }}
                    >
                      <PlusIcon aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}

type AiError = Extract<GenerateMicroTestResult, { status: "error" }>["reason"];

/**
 * « Générer avec l'IA » (#86) : le porteur dit ce que le micro-test doit couvrir, l'IA remplit
 * le brouillon. Formulaire à part (pas dans celui du brouillon : un formulaire ne s'imbrique pas).
 */
function AiPanel({
  campaignId,
  plan,
  onDraft,
}: {
  campaignId: string;
  plan: Plan;
  onDraft: (draft: Extract<GenerateMicroTestResult, { status: "generated" }>["draft"]) => void;
}) {
  const [errors, setErrors] = useState<GuidanceErrors>({});
  const [error, setError] = useState<AiError | null>(null);
  const [pending, startTransition] = useTransition();

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const guidance = readGuidance(new FormData(event.currentTarget));
    setErrors({});
    setError(null);
    startTransition(async () => {
      const result = await generateMicroTestAction(campaignId, guidance);
      if (result.status === "generated") onDraft(result.draft);
      else if (result.status === "invalid") setErrors(result.errors);
      else setError(result.reason);
    });
  }

  return (
    <details className="group rounded-lg border bg-card" data-testid="ai-panel">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 font-semibold select-none [&::-webkit-details-marker]:hidden">
        <SparklesIcon aria-hidden className="size-4 text-primary-text" />
        {t("web.microTestNew.ai.title")}
      </summary>
      <form onSubmit={generate} noValidate className="flex flex-col gap-5 border-t px-4 py-4">
        <p className="text-sm text-muted-foreground">{t("web.microTestNew.ai.hint")}</p>
        <GuidanceFields
          errors={errors}
          withCount={false}
          notesPlaceholder={t("web.microTestNew.ai.placeholder")}
        />
        {error === "quotaReached" ? (
          <QuotaReached kind="aiGenerationsPerMonth" plan={plan} />
        ) : error ? (
          <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text">
            {t(`web.generation.errors.${error}`)}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pending}>
            {pending ? (
              <Loader2Icon aria-hidden className="animate-spin" />
            ) : (
              <SparklesIcon aria-hidden />
            )}
            {t("web.microTestNew.ai.submit")}
          </Button>
          <span className="text-sm text-muted-foreground" aria-live="polite">
            {pending ? t("web.microTestNew.ai.pending") : null}
          </span>
        </div>
      </form>
    </details>
  );
}

export function MicroTestBuilder({ campaignId, plan }: { campaignId: string; plan: Plan }) {
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [minutes, setMinutes] = useState(String(MICROTEST_LIMITS.minutesDefault));
  const [questions, setQuestions] = useState<DraftQuestion[]>([]);
  const [starter, setStarter] = useState<string>("blank");
  const [errors, setErrors] = useState<MicroTestDraftErrors | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [pending, startTransition] = useTransition();
  const corpusHref = `/app/campaigns/${campaignId}/corpus`;
  const full = questions.length >= MICROTEST_DRAFT_LIMITS.questionsMax;

  function applyStarter(id: string) {
    const chosen = MICROTEST_STARTERS.find((s) => s.id === id);
    if (!chosen) return;
    setStarter(id);
    setQuestions(chosen.questions.map((q) => newQuestion(q.type, q)));
    if (!title.trim() && chosen.title) setTitle(chosen.title);
    setErrors(null);
    toast.success(
      t("web.microTestNew.starters.applied", {
        name: t(`web.microTestNew.starters.${chosen.id}.name`),
      }),
    );
  }

  const add = (question: DraftQuestion) => {
    if (!full) setQuestions((list) => [...list, question]);
  };
  const update = (key: number, next: DraftQuestion) =>
    setQuestions((list) => list.map((q) => (q.key === key ? next : q)));
  const move = (index: number, delta: -1 | 1) =>
    setQuestions((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      if (item) next.splice(index + delta, 0, item);
      return next;
    });
  // Les erreurs sont rangées par position : on les oublie dès que la liste change de forme.
  const remove = (key: number) => {
    setQuestions((list) => list.filter((q) => q.key !== key));
    setErrors(null);
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotFound(false);
    startTransition(async () => {
      // En cas de succès, l'action redirige vers le corpus.
      const result = await createMicroTestAction(campaignId, {
        title,
        instructions,
        estimatedMinutes: minutes,
        questions: questions.map((q) => ({
          type: q.type,
          prompt: q.prompt,
          options: hasOptions(q.type) ? q.options.map((o) => o.value) : [],
          required: q.required,
        })),
      });
      if (result.status === "invalid") setErrors(result.errors);
      else setNotFound(true);
    });
  }

  const mtError = (field: MicroTestField) => {
    const code = errors?.microTest[field];
    return code ? microTestError(field, code) : null;
  };

  function fillFromAi(draft: Extract<GenerateMicroTestResult, { status: "generated" }>["draft"]) {
    setTitle(draft.microTest.title);
    setInstructions(draft.microTest.instructions ?? "");
    setMinutes(String(draft.microTest.estimatedMinutes));
    setQuestions(
      draft.questions.map((q) => newQuestion(q.type, { ...q, options: q.options ?? undefined })),
    );
    setStarter("");
    setErrors(null);
    toast.success(t("web.microTestNew.ai.done"));
  }

  return (
    <div className="flex flex-col gap-8">
      <AiPanel campaignId={campaignId} plan={plan} onDraft={fillFromAi} />
      <form onSubmit={submit} noValidate className="flex flex-col gap-8">
        <section aria-labelledby="starters-title" className="flex flex-col gap-3">
          <div>
            <h2 id="starters-title" className="font-semibold">
              {t("web.microTestNew.starters.title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("web.microTestNew.starters.hint")}</p>
          </div>
          <div
            className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
            role="radiogroup"
            aria-labelledby="starters-title"
          >
            {MICROTEST_STARTERS.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={starter === s.id}
                onClick={() => applyStarter(s.id)}
                data-testid={`starter-${s.id}`}
                className={cn(
                  "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                  starter === s.id && "border-primary bg-primary/5",
                )}
              >
                <span className="text-sm font-medium">
                  {t(`web.microTestNew.starters.${s.id}.name`)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {t(`web.microTestNew.starters.${s.id}.description`)}
                </span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="task-title" className="flex flex-col gap-4">
          <h2 id="task-title" className="font-semibold">
            {t("web.microTestNew.task")}
          </h2>
          <div className="flex flex-col gap-2">
            <Label htmlFor="draft-title">{t("web.corpus.form.fields.title.label")}</Label>
            <Input
              id="draft-title"
              value={title}
              maxLength={MICROTEST_LIMITS.titleMax}
              onChange={(event) => setTitle(event.target.value)}
              aria-invalid={Boolean(errors?.microTest.title)}
              aria-describedby="draft-title-error draft-title-hint"
            />
            <FieldError id="draft-title-error" message={mtError("title")} />
            <p id="draft-title-hint" className="text-xs text-muted-foreground">
              {t("web.corpus.form.fields.title.hint")}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="draft-instructions">
              {t("web.corpus.form.fields.instructions.label")}
              <span className="font-normal text-muted-foreground">
                ({t("web.corpus.form.optional")})
              </span>
            </Label>
            <Textarea
              id="draft-instructions"
              rows={3}
              value={instructions}
              maxLength={MICROTEST_LIMITS.instructionsMax}
              onChange={(event) => setInstructions(event.target.value)}
              aria-invalid={Boolean(errors?.microTest.instructions)}
              aria-describedby="draft-instructions-error draft-instructions-hint"
            />
            <FieldError id="draft-instructions-error" message={mtError("instructions")} />
            <p id="draft-instructions-hint" className="text-xs text-muted-foreground">
              {t("web.corpus.form.fields.instructions.hint")}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="draft-minutes">
              {t("web.corpus.form.fields.estimatedMinutes.label")}
            </Label>
            <Input
              id="draft-minutes"
              type="number"
              inputMode="numeric"
              min={MICROTEST_LIMITS.minutesMin}
              max={MICROTEST_LIMITS.minutesMax}
              value={minutes}
              onChange={(event) => setMinutes(event.target.value)}
              className="w-24"
              aria-invalid={Boolean(errors?.microTest.estimatedMinutes)}
              aria-describedby="draft-minutes-error"
            />
            <FieldError id="draft-minutes-error" message={mtError("estimatedMinutes")} />
          </div>
        </section>

        <section aria-labelledby="questions-title" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="questions-title" className="font-semibold">
              {t("web.microTestNew.questions.title")}
            </h2>
            <p className="text-sm text-muted-foreground" data-testid="draft-count">
              {t("web.microTestNew.questions.count", {
                count: questions.length,
                max: MICROTEST_DRAFT_LIMITS.questionsMax,
              })}
            </p>
          </div>
          {questions.length === 0 ? (
            <p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
              {t("web.microTestNew.questions.empty")}
            </p>
          ) : (
            <ol className="flex flex-col gap-3">
              {questions.map((q, index) => (
                <QuestionEditor
                  key={q.key}
                  question={q}
                  position={index}
                  count={questions.length}
                  errors={errors?.questions[index]}
                  onChange={(next) => update(q.key, next)}
                  onMove={(delta) => move(index, delta)}
                  onRemove={() => remove(q.key)}
                />
              ))}
            </ol>
          )}
          <div className="flex flex-col gap-2 rounded-lg border bg-card p-3">
            <p className="text-sm font-medium">{t("web.microTestNew.questions.add")}</p>
            <div className="flex flex-wrap gap-2">
              {QUESTION_KINDS.map((kind) => (
                <Button
                  key={kind}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={full}
                  onClick={() => add(newQuestion(kind))}
                  data-testid={`add-${kind}`}
                >
                  <QuestionTypeLabel type={kind} />
                </Button>
              ))}
              {full ? null : <BankPicker onPick={(q) => add(newQuestion(q.type, q))} />}
            </div>
            {full || errors?.tooManyQuestions ? (
              <p className="text-sm text-warning-text">
                {t("web.microTestNew.questions.tooMany", {
                  max: MICROTEST_DRAFT_LIMITS.questionsMax,
                })}
              </p>
            ) : null}
          </div>
        </section>

        {errors || notFound ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
          >
            {t(notFound ? "web.microTestNew.errors.notFound" : "web.microTestNew.errors.invalid")}
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            <Link href={corpusHref}>{t("web.microTestNew.cancel")}</Link>
          </Button>
          <Button type="submit" disabled={pending}>
            {pending ? t("web.microTestNew.submitting") : t("web.microTestNew.submit")}
          </Button>
        </div>
      </form>
    </div>
  );
}
