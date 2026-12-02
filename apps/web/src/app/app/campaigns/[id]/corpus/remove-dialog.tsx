"use client";

import { removalMode } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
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
import { removeMicroTestAction } from "./actions";

/** Confirmation avant de supprimer (jamais attribué) ou d'archiver (déjà attribué) un micro-test. */
export function RemoveDialog({
  campaignId,
  microTest,
  trigger,
}: {
  campaignId: string;
  microTest: { id: string; title: string; assignmentCount: number };
  trigger: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const mode = removalMode(microTest.assignmentCount);

  function confirm() {
    startTransition(async () => {
      const result = await removeMicroTestAction(campaignId, microTest.id);
      if (result === "notFound") {
        toast.error(t("web.corpus.toasts.notFound"));
        router.refresh();
      } else {
        // Le serveur a pu archiver un micro-test attribué entre-temps : on suit sa réponse.
        toast.success(
          t(result === "archive" ? "web.corpus.toasts.archived" : "web.corpus.toasts.deleted"),
        );
      }
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("web.corpus.remove.title", { title: microTest.title })}</DialogTitle>
          <DialogDescription>
            {t(
              mode === "archive" ? "web.corpus.remove.archiveBody" : "web.corpus.remove.deleteBody",
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("web.corpus.remove.cancel")}</Button>
          </DialogClose>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {t(
              mode === "archive"
                ? "web.corpus.remove.confirmArchive"
                : "web.corpus.remove.confirmDelete",
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
