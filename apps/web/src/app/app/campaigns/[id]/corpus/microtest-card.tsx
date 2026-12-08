"use client";

import { t } from "@microbeta/i18n";
import { ClockIcon, ListChecksIcon, PencilIcon, SendIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import type { CorpusMicroTest } from "@/server/microtests";
import { MicroTestDialog } from "./microtest-dialog";
import { RemoveMicroTestDialog } from "./remove-dialog";

function questionsLabel(count: number): string {
  if (count === 0) return t("web.corpus.card.questionsNone");
  return count === 1
    ? t("web.corpus.card.questionsOne")
    : t("web.corpus.card.questionsMany", { count });
}

/** Contenu d'une carte du corpus (la poignée et le cadre viennent de SortableList). */
export function MicroTestCard({
  campaignId,
  microTest,
  index,
}: {
  campaignId: string;
  microTest: CorpusMicroTest;
  index: number;
}) {
  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-xs text-muted-foreground">
            {t("web.corpus.card.position", { position: index + 1 })}
          </span>
          <h3 className="font-medium" data-testid="microtest-title">
            <Link
              href={`/app/campaigns/${campaignId}/corpus/${microTest.id}`}
              className="hover:underline"
            >
              {microTest.title}
            </Link>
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
        <RemoveMicroTestDialog
          campaignId={campaignId}
          microTest={microTest}
          trigger={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t("web.corpus.card.removeLabel", { title: microTest.title })}
              title={t("web.corpus.card.remove")}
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
