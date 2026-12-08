"use client";

import { IMPORT_ACCEPT, IMPORT_LIMITS, type Plan } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { FileUpIcon, Loader2Icon } from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { importCorpusAction, type ImportCorpusResult } from "./actions";
import { GuidanceFields, type GuidanceErrors } from "./guidance-fields";

type ErrorReason = Extract<ImportCorpusResult, { status: "error" }>["reason"];

const MAX_MB = IMPORT_LIMITS.fileBytesMax / (1024 * 1024);

/**
 * « Importer un fichier » (#76) : le porteur dépose son plan de test (Excel, CSV, Word, PDF,
 * texte) ; l'IA le range en micro-tests. Le fichier est lu côté serveur puis oublié.
 */
export function ImportDialog({ campaignId, plan }: { campaignId: string; plan: Plan }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<ErrorReason | null>(null);
  const [fieldErrors, setFieldErrors] = useState<GuidanceErrors>({});
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    setFieldErrors({});
    // Vérifié aussi côté serveur ; ici pour éviter d'envoyer un gros fichier pour rien.
    const file = form.get("file");
    if (!(file instanceof File) || file.name === "") return setError("noFile");
    if (file.size > IMPORT_LIMITS.fileBytesMax) return setError("tooLarge");

    startTransition(async () => {
      const result = await importCorpusAction(campaignId, form);
      if (result.status === "imported") {
        setOpen(false);
        toast.success(t("web.import.done", { count: result.microTestCount }));
        if (result.truncated) toast.warning(t("web.import.truncated"));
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
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <FileUpIcon aria-hidden />
          {t("web.import.open")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t("web.import.title")}</DialogTitle>
          <DialogDescription>{t("web.import.description")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="import-file">{t("web.import.file.label")}</Label>
            <input
              id="import-file"
              name="file"
              type="file"
              accept={IMPORT_ACCEPT}
              aria-describedby="import-file-hint"
              className="text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-secondary file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-secondary-foreground hover:file:bg-accent"
            />
            <p id="import-file-hint" className="text-xs text-muted-foreground">
              {t("web.import.file.hint", { max: MAX_MB })}
            </p>
          </div>

          <GuidanceFields
            errors={fieldErrors}
            withCount={false}
            notesPlaceholder={t("web.import.notesPlaceholder")}
          />

          {error === "quotaReached" ? (
            <QuotaReached kind="aiGenerationsPerMonth" plan={plan} />
          ) : error ? (
            <p
              role="alert"
              className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
            >
              {t(`web.import.errors.${error}`, { max: MAX_MB })}
            </p>
          ) : null}
          <p className="text-sm" aria-live="polite">
            {pending ? (
              <span className="inline-flex items-center gap-2">
                <Loader2Icon aria-hidden className="size-4 animate-spin" />
                {t("web.import.pending")}
              </span>
            ) : (
              <span className="text-muted-foreground">{t("web.import.privacy")}</span>
            )}
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {t("web.generation.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {t("web.import.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
