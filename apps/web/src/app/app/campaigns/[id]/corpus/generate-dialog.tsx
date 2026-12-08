"use client";

import type { Plan } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ChevronRightIcon, Loader2Icon, SparklesIcon } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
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
import { GuidanceFields, readGuidance, type GuidanceErrors } from "./guidance-fields";

type ErrorKey =
  "invalidOutput" | "refused" | "unavailable" | "notEmpty" | "notFound" | "quotaReached";
/**
 * « Générer avec l'IA » : la description du produit, et les réglages du porteur pour guider
 * l'IA (consignes, nombre de micro-tests, durée, types de question, ton). Revalidés côté serveur.
 * Avec `replaceCount` (#86), régénère un corpus existant, après confirmation.
 */
export function GenerateDialog({
  campaignId,
  productDescription,
  plan,
  replaceCount,
}: {
  campaignId: string;
  productDescription: string;
  plan: Plan;
  /** Micro-tests actuels, remplacés par la régénération ; absent sur un corpus vide. */
  replaceCount?: number;
}) {
  const replace = replaceCount !== undefined;
  const [open, setOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [fieldErrors, setFieldErrors] = useState<GuidanceErrors>({});
  const [pending, startTransition] = useTransition();

  function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const guidance = readGuidance(new FormData(event.currentTarget));
    setError(null);
    setFieldErrors({});
    startTransition(async () => {
      const result = await generateCorpusAction(
        campaignId,
        guidance,
        replace ? "replace" : "empty",
      );
      if (result.status === "generated") {
        setOpen(false);
        toast.success(
          replace
            ? t("web.generation.regenerate.done", {
                count: result.microTestCount,
                archived: result.replaced.archived,
              })
            : t("web.generation.done", { count: result.microTestCount }),
        );
      } else if (result.status === "invalid") {
        setFieldErrors(result.errors);
      } else {
        setError(result.reason);
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setError(null);
          setFieldErrors({});
          setConfirmed(false);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant={replace ? "outline" : "default"}>
          <SparklesIcon aria-hidden />
          {t(replace ? "web.generation.regenerate.open" : "web.generation.open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {t(replace ? "web.generation.regenerate.title" : "web.generation.title")}
          </DialogTitle>
          <DialogDescription>{t("web.generation.description")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={generate} noValidate className="flex flex-col gap-5">
          <details className="group text-sm">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium select-none [&::-webkit-details-marker]:hidden">
              <ChevronRightIcon
                aria-hidden
                className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none"
              />
              {t("web.generation.source")}
            </summary>
            <blockquote className="mt-2 max-h-40 overflow-y-auto rounded-lg border bg-card px-3 py-2 whitespace-pre-line text-muted-foreground">
              {productDescription}
            </blockquote>
            <p className="mt-1 text-xs text-muted-foreground">{t("web.generation.editHint")}</p>
          </details>

          <GuidanceFields
            errors={fieldErrors}
            withCount
            notesPlaceholder={t("web.generation.guidance.notes.placeholder")}
          />

          {replace ? (
            <div className="flex flex-col gap-3 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm">
              <p className="text-warning-text">
                {t("web.generation.regenerate.warning", { count: replaceCount })}
              </p>
              <label className="inline-flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  className="size-4 accent-primary"
                />
                {t("web.generation.regenerate.confirm")}
              </label>
            </div>
          ) : null}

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
              <Button type="button" variant="outline">
                {t("web.generation.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending || (replace && !confirmed)}>
              {t(replace ? "web.generation.regenerate.submit" : "web.generation.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
