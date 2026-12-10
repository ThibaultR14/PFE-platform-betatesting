import { isCampaignEditable } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getOwnerCampaign } from "@/server/campaigns";
import { requireOwner } from "@/server/session";
import { GuildSection } from "./guild-section";
import { InviteLink } from "./invite-link";
import { RhythmForm } from "./rhythm-form";

export const metadata: Metadata = {
  title: `${t("web.campaign.tabs.settings")} · ${t("app.name")}`,
};

/** Onglet Réglages : recrutement (lien d'invitation, serveur du porteur), rythme et relances. */
export default async function SettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireOwner();
  const campaign = await getOwnerCampaign(owner.id, id);
  if (!campaign) notFound();
  const editable = isCampaignEditable(campaign.status);
  const webUrl = process.env.PUBLIC_WEB_URL || process.env.AUTH_URL || "";
  const inviteUrl = `${webUrl.replace(/\/$/, "")}/join/${campaign.inviteCode}`;

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <section className="flex flex-col gap-3" aria-labelledby="invite-title">
        <h2 id="invite-title" className="text-xl font-semibold">
          {t("web.settings.invite.title")}
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">{t("web.settings.invite.hint")}</p>
        <InviteLink url={inviteUrl} />
        {campaign.status === "ACTIVE" ? null : (
          <p className="text-sm text-muted-foreground">{t("web.settings.invite.notActive")}</p>
        )}
      </section>
      <GuildSection
        // Le Client ID OAuth2 du site est l'Application ID du bot (docs/dev-setup.md, étape 3).
        applicationId={process.env.AUTH_DISCORD_ID || null}
        guildId={campaign.discordGuildId}
        channelId={campaign.announceChannelId}
        active={campaign.status === "ACTIVE"}
      />
      <section className="flex flex-col gap-6" aria-labelledby="settings-title">
        <div className="flex flex-col gap-1">
          <h2 id="settings-title" className="text-xl font-semibold">
            {t("web.settings.title")}
          </h2>
          <p className="max-w-prose text-sm text-muted-foreground">{t("web.settings.intro")}</p>
        </div>
        {editable ? null : <p className="text-sm">{t("web.settings.notEditable")}</p>}
        <RhythmForm
          campaignId={id}
          disabled={!editable}
          initial={{
            cadenceHours: campaign.cadenceHours,
            reminder1Hours: campaign.reminder1Hours,
            reminder2Hours: campaign.reminder2Hours,
          }}
        />
      </section>
    </div>
  );
}
