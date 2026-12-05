import { parseQuestionSnapshot } from "./results";

/*
 * Export CSV des réponses (W11), lisible tel quel par Excel en français :
 * BOM UTF-8, séparateur `;`, fins de ligne CRLF.
 */

export const CSV_BOM = "﻿";
export const CSV_SEPARATOR = ";";
const EOL = "\r\n";

/** Premiers caractères qu'Excel interprète comme une formule (OWASP « CSV injection »). */
const FORMULA_START = /^[=+\-@\t\r]/;
/** Ce qui oblige à mettre la cellule entre guillemets. */
const NEEDS_QUOTES = /[";\r\n]|^\s|\s$/;

export type CsvCell = string | number | null | undefined;

/**
 * Une cellule : les nombres tels quels, le texte neutralisé s'il ressemble à une formule
 * (apostrophe devant), puis entre guillemets si besoin (guillemets doublés).
 */
export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Fichier CSV complet : BOM, une ligne par tableau, séparateur `;`, CRLF (y compris à la fin). */
export function toCsv(rows: readonly (readonly CsvCell[])[]): string {
  return CSV_BOM + rows.map((row) => row.map(csvCell).join(CSV_SEPARATOR) + EOL).join("");
}

/** Une réponse à exporter, telle que lue en base. */
export interface ExportAnswer {
  testerName: string;
  microTestPosition: number;
  microTestTitle: string;
  questionPosition: number;
  questionSnapshot: unknown;
  value: unknown;
  channel: "DISCORD" | "WEB";
  createdAt: Date;
}

/** Textes de l'export, fournis par `packages/i18n` (le paquet `core` n'affiche rien lui-même). */
export interface ExportLabels {
  headers: readonly [
    tester: string,
    microTest: string,
    question: string,
    type: string,
    version: string,
    answer: string,
    skipped: string,
    channel: string,
    date: string,
  ];
  types: Record<"TEXT" | "RATING" | "SINGLE" | "MULTI" | "YESNO", string>;
  yes: string;
  no: string;
  skippedYes: string;
  channels: Record<"DISCORD" | "WEB", string>;
  /** Date et heure lisibles (ex. à Paris). */
  formatDate: (date: Date) => string;
}

/** Séparateur des choix d'une réponse à choix multiple, dans une seule cellule. */
export const MULTI_SEPARATOR = " | ";

function valueCell(value: unknown, labels: ExportLabels): CsvCell {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? labels.yes : labels.no;
  if (typeof value === "number" || typeof value === "string") return value;
  if (Array.isArray(value)) return value.map(String).join(MULTI_SEPARATOR);
  return JSON.stringify(value);
}

/**
 * Lignes du CSV : en-têtes, puis une ligne par réponse, dans l'ordre micro-test, question, date.
 * La question est celle **telle qu'elle a été posée** (copie gardée dans la réponse).
 */
export function answerExportRows(
  answers: readonly ExportAnswer[],
  labels: ExportLabels,
): CsvCell[][] {
  const sorted = [...answers].sort(
    (a, b) =>
      a.microTestPosition - b.microTestPosition ||
      a.questionPosition - b.questionPosition ||
      a.createdAt.getTime() - b.createdAt.getTime(),
  );
  return [
    [...labels.headers],
    ...sorted.map((answer) => {
      const snapshot = parseQuestionSnapshot(answer.questionSnapshot);
      const skipped = answer.value === null || answer.value === undefined;
      return [
        answer.testerName,
        answer.microTestTitle,
        snapshot?.prompt ?? "",
        snapshot ? labels.types[snapshot.type] : "",
        snapshot?.version ?? "",
        valueCell(answer.value, labels),
        skipped ? labels.skippedYes : "",
        labels.channels[answer.channel],
        labels.formatDate(answer.createdAt),
      ];
    }),
  ];
}

/** Nom de fichier ASCII sûr : `reponses-<campagne>-<AAAA-MM-JJ>.csv`. */
export function exportFileName(campaignName: string, date: string): string {
  const slug = campaignName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50);
  return `reponses-${slug || "campagne"}-${date}.csv`;
}
