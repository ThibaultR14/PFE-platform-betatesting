import { PLAN_LIMITS, type Plan } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QuotaMeter } from "@/components/quota";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { billingGateway } from "@/server/billing";
import { ownerQuotas } from "@/server/quota";
import { requireOwner } from "@/server/session";
import { manageAction, upgradeAction } from "./actions";

export const metadata: Metadata = { title: `${t("web.plan.title")} · ${t("app.name")}` };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const LIMIT_KEYS = ["activeCampaigns", "testersPerCampaign", "aiGenerationsPerMonth"] as const;

async function proPriceText() {
  try {
    const price = await billingGateway().proPrice();
    if (!price) return t("web.plan.priceUnknown");
    const amount = new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: price.currency.toUpperCase(),
      minimumFractionDigits: price.amount % 100 === 0 ? 0 : 2,
    }).format(price.amount / 100);
    return t("web.plan.pricePro", { price: amount });
  } catch {
    return t("web.plan.priceUnknown");
  }
}

function PlanCard({
  plan,
  price,
  current,
  action,
}: {
  plan: Plan;
  price: string;
  current: boolean;
  action?: React.ReactNode;
}) {
  return (
    <Card className={current ? "ring-2 ring-primary" : undefined} data-testid={`plan-${plan}`}>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">{t(`web.plan.names.${plan}`)}</h2>
          {current ? (
            <span className="text-xs font-medium text-primary">{t("web.plan.yourPlan")}</span>
          ) : null}
        </div>
        <p className="text-2xl font-semibold">{price}</p>
        <ul className="flex flex-col gap-2 text-sm">
          {LIMIT_KEYS.map((key) => (
            <li key={key} className="flex items-start gap-2">
              <CheckIcon aria-hidden className="mt-0.5 size-4 text-success" />
              {key === "activeCampaigns" && PLAN_LIMITS[plan][key] === 1
                ? t("web.plan.limits.activeCampaignsOne")
                : t(`web.plan.limits.${key}`, { count: PLAN_LIMITS[plan][key] })}
            </li>
          ))}
        </ul>
        {action}
      </CardContent>
    </Card>
  );
}

/** Page Mon offre : Gratuit ou Pro, souscription par Stripe Checkout, gestion par le portail. */
export default async function PlanPage({ searchParams }: { searchParams: SearchParams }) {
  const owner = await requireOwner();
  const etat = (await searchParams).etat;
  const state = Array.isArray(etat) ? etat[0] : etat;
  const isPro = owner.plan === "PRO";
  const quotas = await ownerQuotas(owner);

  const notice =
    state === "merci"
      ? t(isPro ? "web.plan.returned.active" : "web.plan.returned.success")
      : state === "annule"
        ? t("web.plan.returned.cancelled")
        : null;

  return (
    <section className="flex max-w-3xl flex-col gap-6" aria-labelledby="plan-title">
      <div className="flex flex-col gap-1">
        <h1 id="plan-title" className="text-2xl font-semibold">
          {t("web.plan.title")}
        </h1>
        <p className="text-muted-foreground" data-testid="current-plan">
          {t("web.plan.current", { plan: t(`web.plan.names.${owner.plan}`) })}
        </p>
      </div>

      {notice ? (
        <p
          role="status"
          className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm"
        >
          {notice}
        </p>
      ) : null}
      {state === "indisponible" ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-red-700"
        >
          {t("web.plan.errors.unavailable")}
        </p>
      ) : null}

      <section
        aria-labelledby="quota-title"
        className="flex flex-col gap-4 rounded-lg border bg-card p-4 shadow-sm"
      >
        <h2 id="quota-title" className="font-semibold">
          {t("web.quota.title")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <QuotaMeter status={quotas.activeCampaigns} plan={owner.plan} />
          <QuotaMeter
            status={quotas.aiGenerations}
            plan={owner.plan}
            hint={t("web.quota.aiResetsOn", { date: formatDate(quotas.aiResetsAt) })}
          />
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2">
        <PlanCard plan="FREE" price={t("web.plan.priceFree")} current={!isPro} />
        <PlanCard
          plan="PRO"
          price={await proPriceText()}
          current={isPro}
          action={
            isPro ? (
              <form action={manageAction} className="flex flex-col gap-1">
                <Button type="submit" variant="outline" className="w-fit">
                  {t("web.plan.manage")}
                </Button>
                <p className="text-xs text-muted-foreground">{t("web.plan.manageHint")}</p>
              </form>
            ) : (
              <form action={upgradeAction} className="flex flex-col gap-1">
                <Button type="submit" className="w-fit">
                  {t("web.plan.upgrade")}
                </Button>
                <p className="text-xs text-muted-foreground">{t("web.plan.secure")}</p>
              </form>
            )
          }
        />
      </div>
      <p className="text-xs text-muted-foreground">{t("web.plan.provisional")}</p>
    </section>
  );
}
