"use client";

import { t } from "@microbeta/i18n";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** Onglets de la page campagne. Les suivants (boîte de réception) s'ajoutent ici. */
const TABS = [
  { segment: "dashboard", label: "web.campaign.tabs.dashboard" },
  { segment: "results", label: "web.campaign.tabs.results" },
  { segment: "corpus", label: "web.campaign.tabs.corpus" },
  { segment: "settings", label: "web.campaign.tabs.settings" },
] as const;

export function CampaignTabs({ campaignId }: { campaignId: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={t("web.campaign.tabs.label")} className="border-b">
      <ul className="-mb-px flex gap-4">
        {TABS.map((tab) => {
          const href = `/app/campaigns/${campaignId}/${tab.segment}`;
          const current = pathname.startsWith(href);
          return (
            <li key={tab.segment}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "inline-block border-b-2 px-1 pb-2 text-sm font-medium",
                  current
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {t(tab.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
