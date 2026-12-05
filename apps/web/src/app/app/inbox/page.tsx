import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, formatTime } from "@/lib/format";
import { INBOX_STATES, inboxCampaigns, listInbox, type InboxState } from "@/server/inbox";
import { requireOwner } from "@/server/session";
import { ReplyForm } from "./reply-form";

export const metadata: Metadata = { title: `${t("web.inbox.title")} · ${t("app.name")}` };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const when = (date: Date) => `${formatDate(date)} ${formatTime(date).slice(0, 5)}`;

/** Boîte de réception : questions des testeurs de toutes les campagnes du porteur. */
export default async function InboxPage({ searchParams }: { searchParams: SearchParams }) {
  const owner = await requireOwner();
  const params = await searchParams;
  const campaigns = await inboxCampaigns(owner.id);
  const wanted = first(params.campagne);
  const campaignId = campaigns.some((c) => c.id === wanted) ? (wanted ?? null) : null;
  const stateParam = first(params.etat);
  const state: InboxState = INBOX_STATES.find((s) => s === stateParam) ?? "open";
  const questions = await listInbox(owner.id, { campaignId, state });

  return (
    <section className="flex max-w-3xl flex-col gap-6" aria-labelledby="inbox-title">
      <div className="flex flex-col gap-1">
        <h1 id="inbox-title" className="text-2xl font-semibold">
          {t("web.inbox.title")}
        </h1>
        <p className="max-w-prose text-sm text-muted-foreground">{t("web.inbox.intro")}</p>
      </div>

      {/* Filtres en GET : l'URL se partage et marche sans JavaScript. */}
      <form
        method="get"
        aria-label={t("web.inbox.filters.label")}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("web.inbox.filters.campaign")}
          <select
            name="campagne"
            defaultValue={campaignId ?? ""}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm font-normal"
          >
            <option value="">{t("web.inbox.filters.allCampaigns")}</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          {t("web.inbox.filters.state")}
          <select
            name="etat"
            defaultValue={state}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm font-normal"
          >
            {INBOX_STATES.map((s) => (
              <option key={s} value={s}>
                {t(`web.inbox.states.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" variant="outline">
          {t("web.inbox.filters.apply")}
        </Button>
      </form>

      {questions.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="inbox-empty">
          {t(`web.inbox.empty.${state}`)}
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {questions.map((q) => (
            <li key={q.id}>
              <Card data-testid="inbox-question">
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">
                      {t("web.inbox.from", {
                        tester: q.tester.displayName,
                        campaign: q.tester.campaign.name,
                      })}
                    </p>
                    <StatusBadge kind="tester" status={q.tester.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t("web.inbox.askedAt", { date: when(q.createdAt) })}
                  </p>
                  <blockquote
                    className="border-l-2 pl-3 whitespace-pre-line"
                    data-testid="inbox-body"
                  >
                    {q.body}
                  </blockquote>
                  {q.status === "ANSWERED" ? (
                    <div className="flex flex-col gap-1 rounded-lg bg-muted/50 px-3 py-2">
                      <p className="text-xs font-medium">
                        {t("web.inbox.yourReply")}
                        {q.repliedAt
                          ? ` · ${t("web.inbox.repliedAt", { date: when(q.repliedAt) })}`
                          : null}
                      </p>
                      <p className="text-sm whitespace-pre-line" data-testid="inbox-reply">
                        {q.reply}
                      </p>
                    </div>
                  ) : (
                    <>
                      {q.tester.status === "OPTED_OUT" ? (
                        <p className="text-sm text-muted-foreground">{t("web.inbox.optedOut")}</p>
                      ) : null}
                      <ReplyForm questionId={q.id} tester={q.tester.displayName} />
                    </>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
