import { dateInputFromDeadline } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { requireOwner } from "@/server/session";
import { CampaignForm } from "./campaign-form";

export const metadata: Metadata = { title: `${t("web.campaignForm.title")} · ${t("app.name")}` };

export default async function NewCampaignPage() {
  await requireOwner();

  return (
    <section className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">{t("web.campaignForm.title")}</h1>
        <p className="text-muted-foreground">{t("web.campaignForm.intro")}</p>
      </div>
      {/* « Aujourd'hui » à Paris, minimum du champ date limite. */}
      <CampaignForm today={dateInputFromDeadline(new Date())} />
    </section>
  );
}
