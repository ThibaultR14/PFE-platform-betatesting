import { t } from "@microbeta/i18n";
import { listOwnerCampaigns } from "@/server/campaigns";
import { requireOwner } from "@/server/session";

/** Liste des campagnes du porteur. La création arrive avec W2 (#6). */
export default async function OwnerHomePage() {
  const owner = await requireOwner();
  const campaigns = await listOwnerCampaigns(owner.id);

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("web.campaigns.title")}</h1>
      {campaigns.length === 0 ? (
        <p className="text-slate-500">{t("web.campaigns.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {campaigns.map((campaign) => (
            <li
              key={campaign.id}
              className="rounded-lg border border-slate-200 bg-white px-4 py-3 shadow-sm"
            >
              {campaign.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
