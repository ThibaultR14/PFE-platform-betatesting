"use client";

import { REPLY_MAX } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { replyAction, type ReplyFormState } from "./actions";

/** Formulaire de réponse sous une question en attente. */
export function ReplyForm({ questionId, tester }: { questionId: string; tester: string }) {
  const [state, formAction, pending] = useActionState<ReplyFormState, FormData>(
    async (previous, formData) => {
      const result = await replyAction(questionId, previous, formData);
      // Ici et pas dans un effet : une fois répondue, la question quitte la liste « en attente »
      // et ce formulaire est démonté avant qu'un effet ne tourne.
      if (result?.status === "sent") toast.success(t("web.inbox.reply.sent", { tester }));
      return result;
    },
    null,
  );
  const id = `reply-${questionId}`;
  const error = state?.status === "error" ? state.error : null;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-2">
      <Label htmlFor={id}>{t("web.inbox.reply.label", { tester })}</Label>
      <Textarea
        id={id}
        name="reply"
        rows={3}
        maxLength={REPLY_MAX}
        defaultValue={state?.status === "error" ? state.value : ""}
        key={state?.status === "error" ? `e${state.value}` : "fresh"}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error ${id}-hint` : `${id}-hint`}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive-text">
          {t(`web.inbox.reply.errors.${error}`, { max: REPLY_MAX })}
        </p>
      ) : null}
      <p id={`${id}-hint`} className="text-xs text-muted-foreground">
        {t("web.inbox.reply.hint", { max: REPLY_MAX })}
      </p>
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? t("web.inbox.reply.submitting") : t("web.inbox.reply.submit")}
      </Button>
    </form>
  );
}
