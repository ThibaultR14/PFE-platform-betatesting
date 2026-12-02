"use client";

import { t } from "@microbeta/i18n";
import { SortableList } from "@/components/sortable-list";
import type { CorpusMicroTest } from "@/server/microtests";
import { reorderMicroTestsAction } from "./actions";
import { MicroTestCard } from "./microtest-card";

/** Liste des micro-tests du corpus, réordonnable (souris, tactile, clavier). */
export function CorpusEditor({
  campaignId,
  microTests,
}: {
  campaignId: string;
  microTests: CorpusMicroTest[];
}) {
  return (
    <SortableList
      items={microTests}
      label={(mt) => mt.title}
      handleLabel={(mt) => t("web.corpus.card.move", { title: mt.title })}
      onReorder={(ids) => reorderMicroTestsAction(campaignId, ids)}
      reorderFailedMessage={t("web.corpus.toasts.reorderFailed")}
      listTestId="corpus-list"
      itemTestId="microtest-card"
      renderItem={(mt, index) => (
        <MicroTestCard campaignId={campaignId} microTest={mt} index={index} />
      )}
    />
  );
}
