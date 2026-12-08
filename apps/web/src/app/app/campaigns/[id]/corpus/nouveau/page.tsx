import { t } from "@microbeta/i18n";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getOwnerCampaign } from "@/server/campaigns";
import { requireOwner } from "@/server/session";
import { MicroTestBuilder } from "./microtest-builder";

export const metadata: Metadata = { title: `${t("web.microTestNew.title")} · ${t("app.name")}` };

/** Création d'un micro-test complet (#82) : modèle de départ, consignes, questions et formats. */
export default async function NewMicroTestPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireOwner();
  const campaign = await getOwnerCampaign(owner.id, id);
  if (!campaign) notFound();

  return (
    <section className="flex max-w-3xl flex-col gap-6" aria-labelledby="new-microtest-title">
      <div className="flex flex-col gap-2">
        <Link
          href={`/app/campaigns/${id}/corpus`}
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          {t("web.microTestNew.back")}
        </Link>
        <h2 id="new-microtest-title" className="text-xl font-semibold">
          {t("web.microTestNew.title")}
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">{t("web.microTestNew.intro")}</p>
      </div>
      <MicroTestBuilder campaignId={id} plan={owner.plan} />
    </section>
  );
}
