import { parseDiscordUserId } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { SearchIcon } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatInteger } from "@/lib/format";
import { findTesterRecords } from "@/server/tester-deletion";
import { EraseTesterDialog } from "./erase-dialog";

/**
 * Suppression RGPD sur demande : recherche en GET (`?discord=<id>`) des participations d'un compte
 * Discord, toutes campagnes confondues, puis « Tout supprimer » avec confirmation.
 */
export async function EraseSection({ query }: { query: string | undefined }) {
  const discordUserId = parseDiscordUserId(query);
  const invalid = query !== undefined && query.trim() !== "" && !discordUserId;
  const records = discordUserId ? await findTesterRecords(discordUserId) : null;

  return (
    <section aria-labelledby="erase-title" className="flex flex-col gap-3">
      <h2 id="erase-title" className="text-xl font-semibold">
        {t("web.admin.erase.title")}
      </h2>
      <p className="max-w-prose text-sm text-muted-foreground">{t("web.admin.erase.intro")}</p>

      <form method="get" className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="erase-discord">{t("web.admin.erase.field")}</Label>
          <Input
            id="erase-discord"
            name="discord"
            inputMode="numeric"
            autoComplete="off"
            defaultValue={query ?? ""}
            placeholder={t("web.admin.erase.placeholder")}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "erase-discord-error" : undefined}
            className="w-64 font-mono"
          />
        </div>
        <Button type="submit" variant="outline">
          <SearchIcon aria-hidden />
          {t("web.admin.erase.search")}
        </Button>
      </form>
      {invalid && (
        <p id="erase-discord-error" className="text-sm text-destructive-text">
          {t("web.admin.erase.invalid")}
        </p>
      )}

      {records && records.length === 0 && (
        <p className="text-sm text-muted-foreground" data-testid="erase-none">
          {t("web.admin.erase.none")}
        </p>
      )}
      {discordUserId && records && records.length > 0 && (
        <div className="flex flex-col gap-3">
          <p className="text-sm" role="status">
            {records.length === 1
              ? t("web.admin.erase.found.one")
              : t("web.admin.erase.found.many", { count: records.length })}
          </p>
          <div className="overflow-x-auto rounded-lg border shadow-sm">
            <table className="w-full text-sm" data-testid="admin-erase">
              <thead className="bg-card text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("web.admin.erase.columns.campaign")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("web.admin.erase.columns.owner")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("web.admin.erase.columns.name")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("web.admin.erase.columns.status")}
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    {t("web.admin.erase.columns.answers")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("web.admin.erase.columns.joined")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {records.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" className="px-4 py-3 text-left font-normal">
                      {r.campaignName}
                    </th>
                    <td className="px-4 py-3">{r.ownerName}</td>
                    <td className="px-4 py-3">{r.displayName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge kind="tester" status={r.status} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatInteger(r.answers)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                      {formatDate(r.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <EraseTesterDialog discordUserId={discordUserId} count={records.length} />
        </div>
      )}
    </section>
  );
}
