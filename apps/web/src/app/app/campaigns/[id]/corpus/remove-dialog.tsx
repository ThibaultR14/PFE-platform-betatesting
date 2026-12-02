"use client";

import { removalMode } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { ReactNode } from "react";
import { RemoveDialog } from "@/components/remove-dialog";
import { removeMicroTestAction } from "./actions";

/** Confirmation avant de supprimer (jamais attribué) ou d'archiver (déjà attribué) un micro-test. */
export function RemoveMicroTestDialog({
  campaignId,
  microTest,
  trigger,
}: {
  campaignId: string;
  microTest: { id: string; title: string; assignmentCount: number };
  trigger: ReactNode;
}) {
  const archive = removalMode(microTest.assignmentCount) === "archive";
  return (
    <RemoveDialog
      trigger={trigger}
      onConfirm={() => removeMicroTestAction(campaignId, microTest.id)}
      texts={{
        title: t("web.corpus.remove.title", { title: microTest.title }),
        body: t(archive ? "web.corpus.remove.archiveBody" : "web.corpus.remove.deleteBody"),
        confirm: t(
          archive ? "web.corpus.remove.confirmArchive" : "web.corpus.remove.confirmDelete",
        ),
        cancel: t("web.corpus.remove.cancel"),
        deleted: t("web.corpus.toasts.deleted"),
        archived: t("web.corpus.toasts.archived"),
        notFound: t("web.corpus.toasts.notFound"),
      }}
    />
  );
}
