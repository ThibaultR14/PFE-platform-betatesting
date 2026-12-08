"use client";

import type { Plan } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { Loader2Icon, SparklesIcon } from "lucide-react";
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
import { generateCorpusAction } from "./actions";

type ErrorKey =
  "invalidOutput" | "refused" | "unavailable" | "notEmpty" | "notFound" | "quotaReached";

/** « Générer avec l'IA » : rappelle la description utilisée, lance la génération, affiche l'issue. */
export function GenerateDialog({
  campaignId,
  productDescription,
  plan,
}: {
  campaignId: string;
  productDescription: string;
  plan: Plan;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [pending, startTransition] = useTransition();

  function generate() {
    setError(null);
    startTransition(async () => {
      const result = await generateCorpusAction(campaignId);
      if (result.status === "generated") {
        setOpen(false);
        toast.success(t("web.generation.done", { count: result.microTestCount }));
        return;
      }
      setError(result.reason);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setError(null);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <SparklesIcon aria-hidden />
          {t("web.generation.open")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("web.generation.title")}</DialogTitle>
          <DialogDescription>{t("web.generation.description")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">{t("web.generation.source")}</p>
          <blockquote className="max-h-40 overflow-y-auto rounded-lg border bg-card px-3 py-2 text-sm whitespace-pre-line text-muted-foreground">
            {productDescription}
          </blockquote>
          <p className="text-xs text-muted-foreground">{t("web.generation.editHint")}</p>
        </div>
        {error === "quotaReached" ? (
          <QuotaReached kind="aiGenerationsPerMonth" plan={plan} />
        ) : error ? (
          <p
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
          >
            {t(`web.generation.errors.${error}`)}
          </p>
        ) : null}
        <p className="text-sm" aria-live="polite">
          {pending ? (
            <span className="inline-flex items-center gap-2">
              <Loader2Icon aria-hidden className="size-4 animate-spin" />
              {t("web.generation.pending")}
            </span>
          ) : (
            <span className="text-muted-foreground">{t("web.generation.duration")}</span>
          )}
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">{t("web.generation.cancel")}</Button>
          </DialogClose>
          <Button onClick={generate} disabled={pending}>
            {t("web.generation.submit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
