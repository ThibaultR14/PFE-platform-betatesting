"use client";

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

export type RemovalResult = "delete" | "archive" | "notFound";

/** Textes de la confirmation, selon ce qui va se passer (effacement ou archivage). */
export interface RemoveDialogTexts {
  title: string;
  body: string;
  confirm: string;
  cancel: string;
  /** Notifications après coup, selon la réponse du serveur. */
  deleted: string;
  archived: string;
  notFound: string;
}

/**
 * Confirmation avant de supprimer ou d'archiver un élément (micro-test, question).
 * Le serveur décide au final : s'il archive alors qu'on annonçait un effacement (une réponse
 * est arrivée entre-temps), la notification suit sa réponse.
 */
export function RemoveDialog({
  texts,
  onConfirm,
  trigger,
}: {
  texts: RemoveDialogTexts;
  onConfirm: () => Promise<RemovalResult>;
  trigger: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await onConfirm();
      if (result === "notFound") {
        toast.error(texts.notFound);
        router.refresh();
      } else {
        toast.success(result === "archive" ? texts.archived : texts.deleted);
      }
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{texts.title}</DialogTitle>
          <DialogDescription>{texts.body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{texts.cancel}</Button>
          </DialogClose>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {texts.confirm}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
