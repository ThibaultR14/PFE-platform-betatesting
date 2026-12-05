import { sharePercent, type QuestionResult, type VersionResult } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { formatDecimal } from "@/lib/format";
import type { ResultQuestion } from "@/server/results";
import { QuestionTypeLabel } from "../corpus/[microTestId]/question-type";
import { HorizontalBars, type BarDatum } from "./horizontal-bars";
import { TextAnswers } from "./text-answers";
import { YesNoBar } from "./yes-no-bar";

/** Lignes (réponse, nombre, part) d'un résultat : tableau pour les lecteurs d'écran et barres. */
function rows(result: QuestionResult): { label: string; count: number; percent: number }[] {
  const base = result.answered;
  switch (result.kind) {
    case "RATING":
      return result.distribution.map((d) => ({
        label: t("web.results.rating.scale", { rating: d.rating }),
        count: d.count,
        percent: sharePercent(d.count, base),
      }));
    case "SINGLE":
    case "MULTI":
      return result.options.map((o) => ({
        label: o.label,
        count: o.count,
        percent: sharePercent(o.count, base),
      }));
    case "YESNO":
      return [
        { label: t("web.results.yes"), count: result.yes, percent: sharePercent(result.yes, base) },
        { label: t("web.results.no"), count: result.no, percent: sharePercent(result.no, base) },
      ];
    case "TEXT":
      return [];
  }
}

function countsLine(result: QuestionResult) {
  const answers = t(result.total === 1 ? "web.results.answers.one" : "web.results.answers.many", {
    count: result.total,
  });
  if (result.skipped === 0) return answers;
  const skipped = t(result.skipped === 1 ? "web.results.skipped.one" : "web.results.skipped.many", {
    count: result.skipped,
  });
  return `${answers} · ${skipped}`;
}

function VersionBlock({ version }: { version: VersionResult }) {
  const { snapshot, result } = version;
  const data = rows(result);
  const bars: BarDatum[] = data.map((r) => ({
    label: r.label,
    count: r.count,
    valueText: t("web.results.valueLabel", { count: r.count, percent: r.percent }),
  }));

  return (
    <div
      className="flex flex-col gap-3"
      data-testid="result-version"
      data-version={snapshot.version}
    >
      <p className="text-xs text-muted-foreground">{countsLine(result)}</p>

      {result.kind === "RATING" ? (
        <div className="flex flex-col gap-3">
          <p className="flex items-baseline gap-2">
            <span className="text-sm text-muted-foreground">{t("web.results.rating.mean")}</span>
            <span className="text-3xl font-semibold" data-testid="rating-mean">
              {result.mean === null
                ? t("web.results.rating.none")
                : t("web.results.rating.meanValue", { mean: formatDecimal(result.mean) })}
            </span>
          </p>
          <HorizontalBars data={bars} />
        </div>
      ) : null}
      {result.kind === "SINGLE" || result.kind === "MULTI" ? (
        <div className="flex flex-col gap-2">
          {result.kind === "MULTI" ? (
            <p className="text-xs text-muted-foreground">
              {t("web.results.multiHint", { count: result.answered })}
            </p>
          ) : null}
          <HorizontalBars data={bars} />
        </div>
      ) : null}
      {result.kind === "YESNO" && result.answered > 0 ? (
        <YesNoBar yes={result.yes} no={result.no} />
      ) : null}
      {result.kind === "TEXT" && result.texts.length > 0 ? (
        <TextAnswers texts={result.texts.map((x) => x.text)} />
      ) : null}

      {data.length > 0 ? (
        <table className="sr-only">
          <caption>{t("web.results.table.caption", { prompt: snapshot.prompt })}</caption>
          <thead>
            <tr>
              <th scope="col">{t("web.results.table.answer")}</th>
              <th scope="col">{t("web.results.table.count")}</th>
              <th scope="col">{t("web.results.table.share")}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.label}>
                <th scope="row">{r.label}</th>
                <td>{r.count}</td>
                <td>{r.percent} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </div>
  );
}

/** Une question et ses résultats, version par version (la plus récente d'abord). */
export function QuestionResultCard({ question }: { question: ResultQuestion }) {
  const many = question.versions.length > 1;
  return (
    <Card data-testid="question-result">
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              <QuestionTypeLabel type={question.type} />
            </span>
            {question.archived ? (
              <span className="text-xs text-muted-foreground">
                {t("web.results.questionArchived")}
              </span>
            ) : null}
          </div>
          <h4 className="font-medium" data-testid="result-prompt">
            {question.prompt}
          </h4>
          {many ? (
            <p className="text-xs text-muted-foreground">{t("web.results.versions.note")}</p>
          ) : null}
        </div>

        {question.versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("web.results.noAnswer")}</p>
        ) : (
          question.versions.map((version) => {
            const current = version.snapshot.version === question.version;
            return (
              <section
                key={version.snapshot.version}
                className="flex flex-col gap-2 border-t pt-3 first:border-t-0 first:pt-0"
              >
                {many ? (
                  <div className="flex flex-col gap-0.5">
                    <h5 className="text-sm font-medium">
                      {current
                        ? t("web.results.versions.current")
                        : t("web.results.versions.previous", { version: version.snapshot.version })}
                    </h5>
                    {version.snapshot.prompt !== question.prompt ? (
                      <p className="text-xs text-muted-foreground">
                        {t("web.results.versions.previousPrompt", {
                          prompt: version.snapshot.prompt,
                        })}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                <VersionBlock version={version} />
              </section>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
