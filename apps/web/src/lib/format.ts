import { DISPLAY_TIME_ZONE } from "@microbeta/core";

const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: DISPLAY_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Date courte à l'heure de Paris, ex. « 20 déc. 2026 ». */
export function formatDate(date: Date): string {
  return dateFormat.format(date);
}

const timeFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: DISPLAY_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Heure à Paris, ex. « 14:05:32 ». */
export function formatTime(date: Date): string {
  return timeFormat.format(date);
}

const decimalFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** Nombre à une décimale au plus, à la française, ex. « 3,5 ». */
export function formatDecimal(value: number): string {
  return decimalFormat.format(value);
}

// Locale sv-SE : format ISO « 2026-12-05 14:03 », triable dans un tableur.
const sortableFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: DISPLAY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

/** Date et heure à Paris, triables, ex. « 2026-12-05 14:03 » (export CSV). */
export function formatSortableDateTime(date: Date): string {
  return sortableFormat.format(date);
}
