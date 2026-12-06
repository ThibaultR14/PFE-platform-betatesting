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

export interface ConfirmDialogTexts {
  title: string;
  body: string;
  confirm: string;
  cancel: string;
}

/** Ce que la notification affiche après la réponse du serveur. */
export type ConfirmResult = { ok: true; message: string } | { ok: false; message: string };

/**
 * Confirmation d'une action destructive et irréversible (ex. suppression RGPD d'un testeur).
 * Bouton rouge, notification selon la réponse du serveur, puis la page est relue.
 */
export function ConfirmDialog({
  texts,
  onConfirm,
  trigger,
}: {
  texts: ConfirmDialogTexts;
  onConfirm: () => Promise<ConfirmResult>;
  trigger: ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const result = await onConfirm();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      setOpen(false);
      router.refresh();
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
