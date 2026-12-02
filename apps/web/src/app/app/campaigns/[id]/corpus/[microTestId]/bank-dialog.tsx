"use client";

import { BANK_CATEGORIES, QUESTION_BANK, t } from "@microbeta/i18n";
import { LibraryIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { insertBankQuestionAction } from "./actions";
import { QuestionTypeLabel } from "./question-type";

/** « Insérer depuis la banque » : questions types par catégorie, copiées en fin de micro-test. */
export function BankDialog({
  campaignId,
  microTestId,
}: {
  campaignId: string;
  microTestId: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function insert(bankId: string) {
    startTransition(async () => {
      const result = await insertBankQuestionAction(campaignId, microTestId, bankId);
      if (result === "inserted") {
        toast.success(t("web.questions.toasts.inserted"));
        setOpen(false);
      } else {
        toast.error(t("web.questions.toasts.notFound"));
        router.refresh();
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <LibraryIcon aria-hidden />
          {t("web.questions.fromBank")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("web.questionBank.title")}</DialogTitle>
          <DialogDescription>{t("web.questionBank.description")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-6">
          {BANK_CATEGORIES.map((category) => (
            <section
              key={category}
              aria-labelledby={`bank-${category}`}
              className="flex flex-col gap-2"
            >
              <h3 id={`bank-${category}`} className="text-sm font-semibold">
                {t(`web.questionBank.categories.${category}`)}
              </h3>
              <ul className="flex flex-col divide-y rounded-lg border">
                {QUESTION_BANK.filter((q) => q.category === category).map((q) => (
                  <li key={q.id} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="text-sm">{q.prompt}</p>
                      <p className="text-xs text-muted-foreground">
                        <QuestionTypeLabel type={q.type} />
                        {q.options ? ` · ${q.options.join(", ")}` : null}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={pending}
                      aria-label={t("web.questionBank.insertLabel", { prompt: q.prompt })}
                      onClick={() => insert(q.id)}
                    >
                      <PlusIcon aria-hidden />
                      {t("web.questionBank.insert")}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
