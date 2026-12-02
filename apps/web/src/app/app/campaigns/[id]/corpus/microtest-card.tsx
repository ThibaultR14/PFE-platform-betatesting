"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { t } from "@microbeta/i18n";
import {
  ClockIcon,
  GripVerticalIcon,
  ListChecksIcon,
  PencilIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CorpusMicroTest } from "@/server/microtests";
import { MicroTestDialog } from "./microtest-dialog";
import { RemoveDialog } from "./remove-dialog";

function questionsLabel(count: number): string {
  if (count === 0) return t("web.corpus.card.questionsNone");
  return count === 1
    ? t("web.corpus.card.questionsOne")
    : t("web.corpus.card.questionsMany", { count });
}

/** Un micro-test du corpus : poignée de déplacement, résumé, actions. */
export function MicroTestCard({
  campaignId,
  microTest,
  index,
}: {
  campaignId: string;
  microTest: CorpusMicroTest;
  index: number;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: microTest.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid="microtest-card"
      className={cn(
        "flex items-start gap-3 rounded-lg border bg-card p-4 shadow-sm",
        isDragging && "relative z-10 shadow-md ring-2 ring-primary/40",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={t("web.corpus.card.move", { title: microTest.title })}
        className="mt-0.5 cursor-grab touch-none rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon aria-hidden className="size-4" />
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-xs text-muted-foreground">
            {t("web.corpus.card.position", { position: index + 1 })}
          </span>
          <h3 className="font-medium" data-testid="microtest-title">
            {microTest.title}
          </h3>
        </div>
        {microTest.instructions ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{microTest.instructions}</p>
        ) : null}
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <li className="inline-flex items-center gap-1">
            <ClockIcon aria-hidden className="size-3.5" />
            {t("web.corpus.card.minutes", { minutes: microTest.estimatedMinutes })}
          </li>
          <li className="inline-flex items-center gap-1">
            <ListChecksIcon aria-hidden className="size-3.5" />
            {questionsLabel(microTest.questionCount)}
          </li>
          {microTest.sentCount > 0 ? (
            <li className="inline-flex items-center gap-1">
              <SendIcon aria-hidden className="size-3.5" />
              {microTest.sentCount === 1
                ? t("web.corpus.card.sentOne")
                : t("web.corpus.card.sentMany", { count: microTest.sentCount })}
            </li>
          ) : null}
        </ul>
      </div>

      <div className="flex shrink-0 gap-1">
        <MicroTestDialog
          campaignId={campaignId}
          microTest={microTest}
          trigger={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("web.corpus.card.editLabel", { title: microTest.title })}
              title={t("web.corpus.card.edit")}
            >
              <PencilIcon aria-hidden />
            </Button>
          }
        />
        <RemoveDialog
          campaignId={campaignId}
          microTest={microTest}
          trigger={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("web.corpus.card.removeLabel", { title: microTest.title })}
              title={t("web.corpus.card.remove")}
              className="text-muted-foreground hover:text-red-700"
            >
              <Trash2Icon aria-hidden />
            </Button>
          }
        />
      </div>
    </li>
  );
}
