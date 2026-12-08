"use client";

import { removalMode } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { PencilIcon, Trash2Icon } from "lucide-react";
import { RemoveDialog } from "@/components/remove-dialog";
import { SortableList } from "@/components/sortable-list";
import { Button } from "@/components/ui/button";
import type { EditorQuestion } from "@/server/questions";
import { removeQuestionAction, reorderQuestionsAction } from "./actions";
import { QuestionDialog } from "./question-dialog";
import { QuestionTypeLabel } from "./question-type";

/** Énoncé raccourci, pour les libellés (poignée, boutons, annonces). */
const short = (prompt: string) => (prompt.length > 60 ? `${prompt.slice(0, 57)}…` : prompt);

function QuestionCard({
  campaignId,
  microTestId,
  question,
  index,
}: {
  campaignId: string;
  microTestId: string;
  question: EditorQuestion;
  index: number;
}) {
  const title = short(question.prompt);
  const archive = removalMode(question.answerCount) === "archive";
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-xs text-muted-foreground">
            {t("web.questions.card.position", { position: index + 1 })}
          </span>
          <p className="font-medium" data-testid="question-prompt">
            {question.prompt}
          </p>
        </div>
        {question.options ? (
          <ul
            className="flex flex-wrap gap-1.5"
            aria-label={t("web.questions.form.fields.options.label")}
          >
            {question.options.map((option) => (
              <li key={option} className="rounded-full border bg-background px-2 py-0.5 text-xs">
                {option}
              </li>
            ))}
          </ul>
        ) : null}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <li data-testid="question-type">
            <QuestionTypeLabel type={question.type} />
          </li>
          {question.required ? null : <li>{t("web.questions.card.optional")}</li>}
          {question.answerCount > 0 ? (
            <li>
              {question.answerCount === 1
                ? t("web.questions.card.answersOne")
                : t("web.questions.card.answersMany", { count: question.answerCount })}
            </li>
          ) : null}
          {question.version > 1 ? (
            <li>{t("web.questions.card.version", { version: question.version })}</li>
          ) : null}
        </ul>
      </div>
      <div className="flex shrink-0 gap-1">
        <QuestionDialog
          campaignId={campaignId}
          microTestId={microTestId}
          question={question}
          trigger={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("web.questions.card.editLabel", { title })}
              title={t("web.questions.card.edit")}
            >
              <PencilIcon aria-hidden />
            </Button>
          }
        />
        <RemoveDialog
          onConfirm={() => removeQuestionAction(campaignId, microTestId, question.id)}
          texts={{
            title: t("web.questions.remove.title", { title }),
            body: t(
              archive ? "web.questions.remove.archiveBody" : "web.questions.remove.deleteBody",
            ),
            confirm: t(
              archive
                ? "web.questions.remove.confirmArchive"
                : "web.questions.remove.confirmDelete",
            ),
            cancel: t("web.questions.remove.cancel"),
            deleted: t("web.questions.toasts.deleted"),
            archived: t("web.questions.toasts.archived"),
            notFound: t("web.questions.toasts.notFound"),
          }}
          trigger={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("web.questions.card.removeLabel", { title })}
              title={t("web.questions.card.remove")}
              className="text-muted-foreground hover:text-destructive-text"
            >
              <Trash2Icon aria-hidden />
            </Button>
          }
        />
      </div>
    </>
  );
}

/** Questions du micro-test, réordonnables (souris, tactile, clavier). */
export function QuestionList({
  campaignId,
  microTestId,
  questions,
}: {
  campaignId: string;
  microTestId: string;
  questions: EditorQuestion[];
}) {
  return (
    <SortableList
      items={questions}
      label={(q) => short(q.prompt)}
      handleLabel={(q) => t("web.questions.card.move", { title: short(q.prompt) })}
      onReorder={(ids) => reorderQuestionsAction(campaignId, microTestId, ids)}
      reorderFailedMessage={t("web.questions.toasts.reorderFailed")}
      listTestId="question-list"
      itemTestId="question-card"
      renderItem={(question, index) => (
        <QuestionCard
          campaignId={campaignId}
          microTestId={microTestId}
          question={question}
          index={index}
        />
      )}
    />
  );
}
