import type { Plan, QuotaKind, QuotaStatus } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import Link from "next/link";
import { useId } from "react";
import { cn } from "@/lib/utils";

/*
 * Quotas de l'offre (#19) : `QuotaMeter` montre la consommation, `QuotaReached` explique une action
 * refusée. Le lien vers Mon offre n'apparaît que pour un porteur Gratuit (Pro est l'offre maximale).
 */

function UpgradeLink({ plan }: { plan: Plan }) {
  if (plan !== "FREE") return null;
  return (
    <Link
      href="/app/offre"
      className="font-medium text-primary-text underline-offset-4 hover:underline"
      data-testid="quota-upgrade"
    >
      {t("web.quota.upgrade")}
    </Link>
  );
}

/** Jauge « 3 sur 10 » d'un quota, orange quand la limite est atteinte. */
export function QuotaMeter({
  status,
  plan,
  hint,
  className,
}: {
  status: QuotaStatus;
  plan: Plan;
  /** Précision sous la jauge (ex. date de remise à zéro du quota mensuel). */
  hint?: string;
  className?: string;
}) {
  const labelId = useId();
  const percent = status.limit === 0 ? 100 : Math.min(100, (status.used / status.limit) * 100);
  const usage = t("web.quota.usage", { used: status.used, limit: status.limit });

  return (
    <div className={cn("flex flex-col gap-1.5", className)} data-testid={`quota-${status.kind}`}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span id={labelId} className="text-muted-foreground">
          {t(`web.quota.meters.${status.kind}`)}
        </span>
        <span className="font-medium tabular-nums">{usage}</span>
      </div>
      <div
        role="meter"
        aria-labelledby={labelId}
        aria-valuemin={0}
        aria-valuemax={status.limit}
        aria-valuenow={Math.min(status.used, status.limit)}
        aria-valuetext={usage}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn("h-full rounded-full", status.reached ? "bg-warning" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </div>
      {status.reached ? (
        <p className="text-xs">
          <span className="font-medium text-warning-text">
            {t(`web.quota.reachedShort.${status.kind}`)}
          </span>{" "}
          <UpgradeLink plan={plan} />
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Message d'une action refusée parce qu'un quota est atteint, avec le lien vers Mon offre. */
export function QuotaReached({ kind, plan }: { kind: QuotaKind; plan: Plan }) {
  return (
    <div
      role="alert"
      data-testid="quota-reached"
      className="flex flex-col gap-1 rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm"
    >
      <p>{t(`web.quota.refused.${kind}`)}</p>
      {plan === "FREE" ? (
        <p>
          {t("web.quota.upgradeHint")} <UpgradeLink plan={plan} />
        </p>
      ) : null}
    </div>
  );
}
