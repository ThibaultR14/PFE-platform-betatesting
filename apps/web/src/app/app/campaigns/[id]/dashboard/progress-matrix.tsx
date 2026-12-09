import type { CellState } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { StatusBadge } from "@/components/status-badge";
import type { CampaignProgress } from "@/server/progress";
import { DeleteTesterDialog } from "./delete-tester-dialog";
import { RemindTesterButton } from "./remind-tester-button";

/** Case de la matrice : badge d'envoi, « En retard », ou un tiret si pas encore attribué. */
function Cell({ state }: { state: CellState }) {
  if (state === "NONE") {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden>—</span>
        <span className="sr-only">{t("web.dashboard.matrix.notAssigned")}</span>
      </span>
    );
  }
  if (state === "LATE") return <StatusBadge kind="late" />;
  return <StatusBadge kind="assignment" status={state} />;
}

/**
 * Matrice testeurs × micro-tests (docs/design.md, `ProgressMatrix`). Tableau HTML : en-têtes de
 * ligne et de colonne lus par les lecteurs d'écran, défilement horizontal si besoin.
 */
export function ProgressMatrix({
  campaignId,
  progress,
}: {
  campaignId: string;
  progress: CampaignProgress;
}) {
  const total = progress.microTests.length;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full border-collapse text-sm" data-testid="progress-matrix">
        <caption className="sr-only">{t("web.dashboard.matrix.caption")}</caption>
        <thead className="bg-muted/50 text-left">
          <tr>
            <th scope="col" className="sticky left-0 bg-muted px-3 py-2 font-medium">
              {t("web.dashboard.matrix.tester")}
            </th>
            <th scope="col" className="px-3 py-2 font-medium whitespace-nowrap">
              {t("web.dashboard.matrix.progress")}
            </th>
            {progress.microTests.map((mt, i) => (
              <th key={mt.id} scope="col" className="px-3 py-2 font-medium" title={mt.title}>
                <span className="block text-xs text-muted-foreground">
                  {t("web.dashboard.matrix.column", { position: i + 1 })}
                </span>
                <span className="block max-w-40 truncate">{mt.title}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {progress.rows.map((row) => (
            <tr key={row.id} data-testid="progress-row">
              <th
                scope="row"
                className="sticky left-0 bg-background px-3 py-2 text-left font-normal"
              >
                <span className="flex items-start justify-between gap-2">
                  <span className="flex flex-col gap-1">
                    <span className="font-medium" data-testid="progress-tester">
                      {row.displayName}
                    </span>
                    <StatusBadge kind="tester" status={row.status} />
                    {row.reminderCount > 0 && (
                      <span
                        className="text-xs text-muted-foreground"
                        data-testid="progress-reminders"
                      >
                        {row.reminderCount === 1
                          ? t("web.dashboard.remind.countOne")
                          : t("web.dashboard.remind.countMany", { count: row.reminderCount })}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center">
                    {row.canRemind && <RemindTesterButton campaignId={campaignId} tester={row} />}
                    <DeleteTesterDialog campaignId={campaignId} tester={row} />
                  </span>
                </span>
              </th>
              <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                {t("web.dashboard.matrix.progressValue", { completed: row.completed, total })}
              </td>
              {row.cells.map((cell) => (
                <td key={cell.microTestId} className="px-3 py-2" data-state={cell.state}>
                  <Cell state={cell.state} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
