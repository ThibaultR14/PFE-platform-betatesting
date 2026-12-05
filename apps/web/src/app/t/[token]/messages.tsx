import { t } from "@microbeta/i18n";
import { formatDate, formatTime } from "@/lib/format";

/** Message plein écran (lien invalide, pas encore ouvert, désinscrit…). */
export function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col gap-2" role="status" data-testid="tester-page-message">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-muted-foreground">{body}</p>
    </div>
  );
}

/** Micro-test terminé : merci, et la date du suivant s'il y en a un. */
export function Done({ nextAt }: { nextAt: Date | null }) {
  return (
    <Message
      title={t("web.testerPage.completed.title")}
      body={`${t("web.testerPage.completed.body")} ${
        nextAt
          ? t("web.testerPage.completed.next", {
              date: `${formatDate(nextAt)} ${formatTime(nextAt).slice(0, 5)}`,
            })
          : t("web.testerPage.completed.last")
      }`}
    />
  );
}
