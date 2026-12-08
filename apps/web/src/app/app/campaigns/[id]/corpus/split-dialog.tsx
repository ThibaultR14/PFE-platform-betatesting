"use client";

import type { Plan } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { Loader2Icon, ScissorsIcon } from "lucide-react";
import { useState, useTransition } from "react";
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
import type { SplitQuestionView } from "@/server/split";
import { applySplitAction, proposeSplitAction, type ProposeSplitResult } from "./actions";

type Proposal = Extract<ProposeSplitResult, { status: "proposed" }>;

type ErrorKey =
  | "invalidOutput"
  | "refused"
  | "unavailable"
  | "tooFewQuestions"
  | "notFound"
  | "invalid"
  | "changed"
  | "quotaReached";

export interface SplitSummary {
  questionCount: number;
  microTestCount: number;
  kept: number;
  possible: boolean;
}

/**
 * « Découper avec l'IA » : demande un découpage, montre l'avant / après, puis l'applique.
 * Rien n'est enregistré avant « Appliquer le découpage ».
 */
export function SplitDialog({
  campaignId,
  summary,
  plan,
}: {
  campaignId: string;
  summary: SplitSummary;
  plan: Plan;
}) {
  const [open, setOpen] = useState(false);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [proposing, startProposing] = useTransition();
  const [applying, startApplying] = useTransition();
  const busy = proposing || applying;

  function propose() {
    setError(null);
    startProposing(async () => {
      const result = await proposeSplitAction(campaignId);
      if (result.status === "proposed") {
        setProposal(result);
        return;
      }
      setError(result.reason);
    });
  }

  function apply() {
    if (!proposal) return;
    setError(null);
    startApplying(async () => {
      const result = await applySplitAction(
        campaignId,
        proposal.after.map(({ questions, ...microTest }) => ({
          ...microTest,
          questionIds: questions.map((q) => q.id),
        })),
      );
      if (result.status === "applied") {
        setOpen(false);
        setProposal(null);
        toast.success(t("web.split.done", { count: result.microTestCount }));
        return;
      }
      setError(result.status);
      if (result.status === "changed") setProposal(null);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setOpen(next);
        if (next) {
          setError(null);
          setProposal(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <ScissorsIcon aria-hidden />
          {t("web.split.open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("web.split.title")}</DialogTitle>
          <DialogDescription>{t("web.split.description")}</DialogDescription>
        </DialogHeader>

        {proposal ? (
          <div className="flex flex-col gap-3">
            <div className="grid gap-4 md:grid-cols-2">
              <Column label={t("web.split.before")} testId="split-before">
                {proposal.before.map((mt) => (
                  <MicroTestPreview
                    key={mt.id}
                    title={mt.title}
                    meta={t("web.split.microTestCount", { count: mt.questions.length })}
                    questions={mt.questions}
                  />
                ))}
              </Column>
              <Column label={t("web.split.after")} testId="split-after">
                {proposal.after.map((mt, i) => (
                  <MicroTestPreview
                    key={i}
                    title={mt.title}
                    instructions={mt.instructions}
                    meta={t("web.split.microTestMeta", {
                      count: mt.questions.length,
                      minutes: mt.estimatedMinutes,
                    })}
                    questions={mt.questions}
                  />
                ))}
              </Column>
            </div>
            {proposal.kept > 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("web.split.kept", { count: proposal.kept })}
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground">{t("web.split.reviewHint")}</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2 text-sm">
            {summary.possible ? (
              <p>
                {t("web.split.scope", {
                  count: summary.questionCount,
                  microTests: summary.microTestCount,
                })}
              </p>
            ) : (
              <p>{t("web.split.tooFew")}</p>
            )}
            {summary.kept > 0 ? (
              <p className="text-muted-foreground">
                {t("web.split.kept", { count: summary.kept })}
              </p>
            ) : null}
          </div>
        )}

        {error === "quotaReached" ? (
          <QuotaReached kind="aiGenerationsPerMonth" plan={plan} />
        ) : error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
          >
            {t(`web.split.errors.${error}`)}
          </p>
        ) : null}
        <p className="text-sm" aria-live="polite">
          {proposing ? (
            <span className="inline-flex items-center gap-2">
              <Loader2Icon aria-hidden className="size-4 animate-spin" />
              {t("web.split.pending")}
            </span>
          ) : proposal ? null : (
            <span className="text-muted-foreground">{t("web.split.duration")}</span>
          )}
        </p>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline" disabled={busy}>
              {t("web.split.cancel")}
            </Button>
          </DialogClose>
          {proposal ? (
            <>
              <Button variant="outline" onClick={propose} disabled={busy}>
                {t("web.split.retry")}
              </Button>
              <Button onClick={apply} disabled={busy}>
                {applying ? <Loader2Icon aria-hidden className="animate-spin" /> : null}
                {applying ? t("web.split.applying") : t("web.split.apply")}
              </Button>
            </>
          ) : (
            <Button onClick={propose} disabled={busy || !summary.possible}>
              {t("web.split.submit")}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Column({
  label,
  testId,
  children,
}: {
  label: string;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={label} data-testid={testId}>
      <h3 className="font-medium">{label}</h3>
      <ol className="flex flex-col gap-2">{children}</ol>
    </section>
  );
}

function MicroTestPreview({
  title,
  instructions,
  meta,
  questions,
}: {
  title: string;
  instructions?: string | null;
  meta: string;
  questions: SplitQuestionView[];
}) {
  return (
    <li className="flex flex-col gap-1 rounded-lg border bg-card px-3 py-2 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium" data-testid="split-microtest-title">
          {title}
        </span>
        <span className="text-xs text-muted-foreground">{meta}</span>
      </div>
      {instructions ? <p className="text-xs text-muted-foreground">{instructions}</p> : null}
      <ol className="list-decimal pl-5 text-sm">
        {questions.map((q) => (
          <li key={q.id} data-testid="split-question">
            {q.prompt}{" "}
            <span className="text-xs text-muted-foreground">
              ({t(`web.questionTypes.${q.type}`)})
            </span>
          </li>
        ))}
      </ol>
    </li>
  );
}
