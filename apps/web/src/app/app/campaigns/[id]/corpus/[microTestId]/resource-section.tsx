"use client";

import {
  isResourceFileType,
  RESOURCE_ACCEPT,
  RESOURCE_LIMITS,
  type ResourceError,
} from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ExternalLinkIcon, FileIcon, LinkIcon, PaperclipIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { SortableList } from "@/components/sortable-list";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatFileSize } from "@/lib/file-size";
import type { ResourceRow } from "@/server/resources";
import {
  addFileResourceAction,
  addLinkResourceAction,
  removeResourceAction,
  reorderResourcesAction,
} from "./actions";
import type { ResourceFormState } from "./resource-state";

type Kind = "link" | "file";

const MAX_SIZE = formatFileSize(RESOURCE_LIMITS.fileBytesMax);

function errorMessage(error: ResourceError): string {
  return t(`web.resources.errors.${error}`, {
    max:
      error === "labelTooLong"
        ? RESOURCE_LIMITS.labelMax
        : error === "tooMany"
          ? RESOURCE_LIMITS.perMicroTestMax
          : MAX_SIZE,
  });
}

/** Le champ concerné par une erreur, pour l'afficher dessous. */
const errorField = (error: ResourceError): "label" | "main" | "form" =>
  error === "labelTooLong" ? "label" : error === "tooMany" ? "form" : "main";

function ResourceForm({
  kind,
  campaignId,
  microTestId,
  onDone,
}: {
  kind: Kind;
  campaignId: string;
  microTestId: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const action = kind === "link" ? addLinkResourceAction : addFileResourceAction;
  const [state, formAction, pending] = useActionState<ResourceFormState, FormData>(
    action.bind(null, campaignId, microTestId),
    null,
  );
  // Fichier trop lourd : refusé avant l'envoi (le serveur le refuserait de toute façon).
  const [localError, setLocalError] = useState<ResourceError | null>(null);

  useEffect(() => {
    if (state?.status === "added") {
      toast.success(t("web.resources.toasts.added"));
      onDone();
    } else if (state?.status === "notFound") {
      toast.error(t("web.resources.toasts.notFound"));
      router.refresh();
      onDone();
    }
  }, [state, onDone, router]);

  const invalid = state?.status === "invalid" ? state : null;
  const error = localError ?? invalid?.error ?? null;
  const where = error ? errorField(error) : null;
  const mainId = `resource-${kind}`;

  function checkSize(event: FormEvent<HTMLFormElement>) {
    if (kind !== "file") return;
    const file = new FormData(event.currentTarget).get("file");
    if (file instanceof File && file.size > RESOURCE_LIMITS.fileBytesMax) {
      event.preventDefault();
      setLocalError("fileTooLarge");
    } else {
      setLocalError(null);
    }
  }

  return (
    <form
      action={formAction}
      onSubmit={checkSize}
      noValidate
      className="flex flex-col gap-5"
      key={JSON.stringify(invalid)}
    >
      {where === "form" && error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          {errorMessage(error)}
        </p>
      ) : null}

      <div className="flex flex-col gap-2">
        <Label htmlFor={mainId}>
          {t(kind === "link" ? "web.resources.form.url.label" : "web.resources.form.file.label")}
        </Label>
        {kind === "link" ? (
          <Input
            id={mainId}
            name="url"
            type="url"
            inputMode="url"
            placeholder={t("web.resources.form.url.placeholder")}
            defaultValue={invalid?.values.url ?? ""}
            maxLength={RESOURCE_LIMITS.urlMax}
            aria-required
            aria-invalid={where === "main"}
            aria-describedby={where === "main" ? `${mainId}-error` : undefined}
          />
        ) : (
          <Input
            id={mainId}
            name="file"
            type="file"
            accept={RESOURCE_ACCEPT}
            aria-required
            aria-invalid={where === "main"}
            aria-describedby={where === "main" ? `${mainId}-error` : undefined}
            onChange={() => setLocalError(null)}
          />
        )}
        {where === "main" && error ? (
          <p id={`${mainId}-error`} className="text-sm text-destructive-text">
            {errorMessage(error)}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor={`${mainId}-label`}>{t("web.resources.form.label.label")}</Label>
        <Input
          id={`${mainId}-label`}
          name="label"
          defaultValue={invalid?.values.label ?? ""}
          maxLength={RESOURCE_LIMITS.labelMax}
          aria-invalid={where === "label"}
          aria-describedby={
            where === "label"
              ? `${mainId}-label-error ${mainId}-label-hint`
              : `${mainId}-label-hint`
          }
        />
        {where === "label" && error ? (
          <p id={`${mainId}-label-error`} className="text-sm text-destructive-text">
            {errorMessage(error)}
          </p>
        ) : null}
        <p id={`${mainId}-label-hint`} className="text-xs text-muted-foreground">
          {t("web.resources.form.label.hint")}
        </p>
      </div>

      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {t("web.resources.form.cancel")}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {pending ? t("web.resources.form.submitting") : t("web.resources.form.submit")}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ResourceDialog({
  kind,
  campaignId,
  microTestId,
  disabled,
}: {
  kind: Kind;
  campaignId: string;
  microTestId: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const Icon = kind === "link" ? LinkIcon : PaperclipIcon;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" disabled={disabled}>
          <Icon aria-hidden />
          {t(kind === "link" ? "web.resources.addLink" : "web.resources.addFile")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t(kind === "link" ? "web.resources.form.linkTitle" : "web.resources.form.fileTitle")}
          </DialogTitle>
          <DialogDescription>
            {kind === "link"
              ? t("web.resources.form.linkDescription")
              : t("web.resources.form.fileDescription", { max: MAX_SIZE })}
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <ResourceForm
            kind={kind}
            campaignId={campaignId}
            microTestId={microTestId}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

/** Ce que voit le porteur d'un document : type, adresse ou taille du fichier. */
function details(resource: ResourceRow): string {
  if (resource.kind === "LINK") return resource.url ?? "";
  const type =
    resource.mimeType && isResourceFileType(resource.mimeType)
      ? t(`web.resources.types.${resource.mimeType}`)
      : "";
  return [type, resource.sizeBytes ? formatFileSize(resource.sizeBytes) : ""]
    .filter(Boolean)
    .join(" · ");
}

function ResourceItem({
  campaignId,
  microTestId,
  resource,
}: {
  campaignId: string;
  microTestId: string;
  resource: ResourceRow;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const href =
    resource.kind === "LINK"
      ? (resource.url ?? "#")
      : `/app/campaigns/${campaignId}/documents/${resource.id}`;
  const Icon = resource.kind === "LINK" ? LinkIcon : FileIcon;

  function remove() {
    startTransition(async () => {
      const ok = await removeResourceAction(campaignId, microTestId, resource.id);
      if (ok) {
        toast.success(t("web.resources.toasts.removed"));
      } else {
        toast.error(t("web.resources.toasts.notFound"));
        router.refresh();
      }
    });
  }

  return (
    <>
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium" data-testid="resource-label">
          {resource.label}
        </span>
        <span className="truncate text-xs text-muted-foreground">{details(resource)}</span>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button asChild variant="ghost" size="icon-sm">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("web.resources.openLabel", { label: resource.label })}
            title={t("web.resources.open")}
          >
            <ExternalLinkIcon aria-hidden />
          </a>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={remove}
          disabled={pending}
          aria-label={t("web.resources.removeLabel", { label: resource.label })}
          title={t("web.resources.remove")}
          className="text-muted-foreground hover:text-destructive-text"
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
    </>
  );
}

/** Section « Documents » de la page d'un micro-test (#83) : liens et fichiers joints. */
export function ResourceSection({
  campaignId,
  microTestId,
  resources,
}: {
  campaignId: string;
  microTestId: string;
  resources: ResourceRow[];
}) {
  const full = resources.length >= RESOURCE_LIMITS.perMicroTestMax;
  return (
    <section
      className="flex flex-col gap-3 rounded-lg border bg-card px-4 py-3"
      aria-labelledby="resources-title"
      data-testid="microtest-resources"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex max-w-prose min-w-0 flex-col gap-1">
          <h3 id="resources-title" className="text-xs font-medium text-muted-foreground">
            {t("web.resources.title")}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t("web.resources.intro", { max: RESOURCE_LIMITS.perMicroTestMax })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ResourceDialog
            kind="link"
            campaignId={campaignId}
            microTestId={microTestId}
            disabled={full}
          />
          <ResourceDialog
            kind="file"
            campaignId={campaignId}
            microTestId={microTestId}
            disabled={full}
          />
        </div>
      </div>
      {resources.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("web.resources.empty")}</p>
      ) : (
        <SortableList
          items={resources}
          label={(r) => r.label}
          handleLabel={(r) => t("web.resources.move", { label: r.label })}
          onReorder={(ids) => reorderResourcesAction(campaignId, microTestId, ids)}
          reorderFailedMessage={t("web.resources.toasts.reorderFailed")}
          listTestId="resource-list"
          itemTestId="resource-item"
          renderItem={(resource) => (
            <ResourceItem campaignId={campaignId} microTestId={microTestId} resource={resource} />
          )}
        />
      )}
    </section>
  );
}
