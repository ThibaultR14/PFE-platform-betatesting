"use client";

import { MICROTEST_LIMITS, type MicroTestField, type MicroTestInputError } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useState, type ReactNode } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveMicroTestAction } from "./actions";
import type { MicroTestFormState } from "./form-state";

export interface EditableMicroTest {
  id: string;
  title: string;
  instructions: string | null;
  estimatedMinutes: number;
}

const PARAMS = {
  min: MICROTEST_LIMITS.minutesMin,
  max: MICROTEST_LIMITS.minutesMax,
};

function errorMessage(field: MicroTestField, error: MicroTestInputError): string {
  const max = field === "title" ? MICROTEST_LIMITS.titleMax : MICROTEST_LIMITS.instructionsMax;
  return t(`web.corpus.form.errors.${error}`, error === "tooLong" ? { max } : PARAMS);
}

function MicroTestForm({
  campaignId,
  microTest,
  onDone,
}: {
  campaignId: string;
  microTest?: EditableMicroTest;
  onDone: () => void;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<MicroTestFormState, FormData>(
    saveMicroTestAction.bind(null, campaignId, microTest?.id ?? null),
    null,
  );

  useEffect(() => {
    if (state?.status === "saved") {
      toast.success(t(microTest ? "web.corpus.toasts.saved" : "web.corpus.toasts.added"));
      onDone();
      // Un micro-test tout neuf n'a pas de question : on ouvre directement son éditeur.
      if (state.addedId) router.push(`/app/campaigns/${campaignId}/corpus/${state.addedId}`);
      else router.refresh();
    } else if (state?.status === "notFound") {
      toast.error(t("web.corpus.toasts.notFound"));
      router.refresh();
      onDone();
    }
  }, [state, microTest, onDone, router, campaignId]);

  const invalid = state?.status === "invalid" ? state : null;
  const value = (field: MicroTestField, initial: string) => invalid?.values[field] ?? initial;

  const field = (
    name: MicroTestField,
    optional: boolean,
    control: (props: object) => ReactNode,
  ) => {
    const id = `microtest-${name}`;
    const error = invalid?.errors[name];
    const describedBy = [error ? `${id}-error` : null, `${id}-hint`].filter(Boolean).join(" ");
    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={id}>
          {t(`web.corpus.form.fields.${name}.label`)}
          {optional ? (
            <span className="font-normal text-muted-foreground">
              ({t("web.corpus.form.optional")})
            </span>
          ) : null}
        </Label>
        {control({
          id,
          name,
          "aria-invalid": Boolean(error),
          "aria-describedby": describedBy,
          "aria-required": optional ? undefined : true,
        })}
        {error ? (
          <p id={`${id}-error`} className="text-sm text-destructive-text">
            {errorMessage(name, error)}
          </p>
        ) : null}
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {t(`web.corpus.form.fields.${name}.hint`, PARAMS)}
        </p>
      </div>
    );
  };

  return (
    <form
      action={formAction}
      noValidate
      className="flex flex-col gap-5"
      key={JSON.stringify(invalid)}
    >
      {field("title", false, (props) => (
        <Input
          {...props}
          defaultValue={value("title", microTest?.title ?? "")}
          maxLength={MICROTEST_LIMITS.titleMax}
        />
      ))}
      {field("instructions", true, (props) => (
        <Textarea
          {...props}
          rows={4}
          defaultValue={value("instructions", microTest?.instructions ?? "")}
          maxLength={MICROTEST_LIMITS.instructionsMax}
        />
      ))}
      {field("estimatedMinutes", false, (props) => (
        <Input
          {...props}
          type="number"
          inputMode="numeric"
          min={MICROTEST_LIMITS.minutesMin}
          max={MICROTEST_LIMITS.minutesMax}
          className="w-24"
          defaultValue={value(
            "estimatedMinutes",
            String(microTest?.estimatedMinutes ?? MICROTEST_LIMITS.minutesDefault),
          )}
        />
      ))}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {t("web.corpus.form.cancel")}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={pending}>
          {pending
            ? t("web.corpus.form.submitting")
            : t(microTest ? "web.corpus.form.submitEdit" : "web.corpus.form.submitAdd")}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Fenêtre d'ajout (sans `microTest`) ou de modification d'un micro-test. */
export function MicroTestDialog({
  campaignId,
  microTest,
  trigger,
}: {
  campaignId: string;
  microTest?: EditableMicroTest;
  trigger: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const title = t(microTest ? "web.corpus.form.editTitle" : "web.corpus.form.addTitle");
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{t("web.corpus.intro")}</DialogDescription>
        </DialogHeader>
        {/* Monté à chaque ouverture : formulaire et état de l'action repartent de zéro. */}
        {open ? (
          <MicroTestForm campaignId={campaignId} microTest={microTest} onDone={close} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
