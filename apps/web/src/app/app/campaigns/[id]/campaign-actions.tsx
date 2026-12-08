"use client";

import {
  availableCampaignActions,
  type CampaignAction,
  type CampaignStatus,
  type LaunchError,
  type Plan,
} from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { CheckIcon, PauseIcon, PlayIcon, RocketIcon } from "lucide-react";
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
} from "@/components/ui/dialog";
import { changeStatusAction } from "./actions";

const ICONS = { launch: RocketIcon, pause: PauseIcon, resume: PlayIcon, finish: CheckIcon };

/** Lancer et terminer demandent une confirmation ; pause et reprise sont immédiates. */
const CONFIRMED = new Set<CampaignAction>(["launch", "finish"]);

type Problem =
  | { kind: "cannotLaunch"; errors: LaunchError[] }
  | { kind: "notAllowed" | "notFound" | "quotaReached" };

/** Boutons de statut de la campagne, dans l'en-tête. */
export function CampaignActions({
  campaignId,
  status,
  plan,
}: {
  campaignId: string;
  status: CampaignStatus;
  plan: Plan;
}) {
  const [confirming, setConfirming] = useState<CampaignAction | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [pending, startTransition] = useTransition();
  const actions = availableCampaignActions(status);

  function run(action: CampaignAction) {
    setProblem(null);
    startTransition(async () => {
      const outcome = await changeStatusAction(campaignId, action);
      setConfirming(null);
      if (outcome.status === "changed") {
        toast.success(t(`web.campaign.actions.done.${action}`));
      } else if (outcome.status === "cannotLaunch") {
        setProblem({ kind: "cannotLaunch", errors: outcome.errors });
      } else {
        setProblem({ kind: outcome.status });
      }
    });
  }

  if (actions.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      <div
        role="group"
        aria-label={t("web.campaign.actions.label")}
        className="flex flex-wrap gap-2"
      >
        {actions.map((action) => {
          const Icon = ICONS[action];
          return (
            <Button
              key={action}
              variant={action === "launch" || action === "resume" ? "default" : "outline"}
              disabled={pending}
              onClick={() => (CONFIRMED.has(action) ? setConfirming(action) : run(action))}
            >
              <Icon aria-hidden />
              {t(`web.campaign.actions.${action}`)}
            </Button>
          );
        })}
      </div>

      {problem?.kind === "quotaReached" ? (
        <QuotaReached kind="activeCampaigns" plan={plan} />
      ) : problem ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          {problem.kind === "cannotLaunch" ? (
            <>
              <p className="font-medium">{t("web.campaign.actions.cannotLaunch")}</p>
              <ul className="mt-1 list-disc pl-5" data-testid="launch-errors">
                {problem.errors.map((error, i) => (
                  <li key={i}>
                    {t(
                      `web.campaign.actions.launchErrors.${error.code}`,
                      "title" in error ? { title: error.title } : {},
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>{t(`web.campaign.actions.${problem.kind}`)}</p>
          )}
        </div>
      ) : null}

      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && !pending) setConfirming(null);
        }}
      >
        {confirming === "launch" || confirming === "finish" ? (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t(`web.campaign.actions.confirm.${confirming}.title`)}</DialogTitle>
              <DialogDescription>
                {t(`web.campaign.actions.confirm.${confirming}.description`)}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" disabled={pending}>
                  {t("web.campaign.actions.cancel")}
                </Button>
              </DialogClose>
              <Button
                variant={confirming === "finish" ? "destructive" : "default"}
                disabled={pending}
                onClick={() => run(confirming)}
              >
                {t(`web.campaign.actions.confirm.${confirming}.submit`)}
              </Button>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
