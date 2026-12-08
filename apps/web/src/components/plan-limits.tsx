import { PLAN_LIMITS, QUOTA_KINDS, type Plan } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { CheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Les limites d'une offre (`PLAN_LIMITS`), une ligne cochée par quota. */
export function PlanLimits({ plan, className }: { plan: Plan; className?: string }) {
  return (
    <ul className={cn("flex flex-col gap-2 text-sm", className)}>
      {QUOTA_KINDS.map((key) => (
        <li key={key} className="flex items-start gap-2">
          <CheckIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-success-text" />
          {key === "activeCampaigns" && PLAN_LIMITS[plan][key] === 1
            ? t("web.plan.limits.activeCampaignsOne")
            : t(`web.plan.limits.${key}`, { count: PLAN_LIMITS[plan][key] })}
        </li>
      ))}
    </ul>
  );
}
