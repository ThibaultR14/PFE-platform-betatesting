"use client";

import { t } from "@microbeta/i18n";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export const TEXT_PAGE_SIZE = 10;

/** Réponses libres, les plus récentes d'abord, 10 par page. */
export function TextAnswers({ texts }: { texts: string[] }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(texts.length / TEXT_PAGE_SIZE));
  const from = page * TEXT_PAGE_SIZE;
  const shown = texts.slice(from, from + TEXT_PAGE_SIZE);

  return (
    <div className="flex flex-col gap-3">
      <ul
        className="flex flex-col divide-y rounded-lg border"
        aria-label={t("web.results.text.label")}
      >
        {shown.map((text, i) => (
          <li
            key={from + i}
            className="px-3 py-2 text-sm whitespace-pre-line"
            data-testid="text-answer"
          >
            {text}
          </li>
        ))}
      </ul>
      {pages > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground" aria-live="polite">
            {t("web.results.text.pageInfo", {
              from: from + 1,
              to: from + shown.length,
              total: texts.length,
            })}
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
            >
              {t("web.results.text.newer")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pages - 1}
              onClick={() => setPage(page + 1)}
            >
              {t("web.results.text.older")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
