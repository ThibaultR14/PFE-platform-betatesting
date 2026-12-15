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

/** Date et heure à Paris, sans les secondes, ex. « 20 déc. 2026 14:05 ». */
export function formatShortDateTime(date: Date): string {
  return `${formatDate(date)} ${formatTime(date).slice(0, 5)}`;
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

const usdFormat = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

/** Montant en dollars, jusqu'à 4 décimales (les appels IA coûtent des fractions de centime). */
export function formatUsd(amount: { toNumber(): number } | number): string {
  return usdFormat.format(typeof amount === "number" ? amount : amount.toNumber());
}

const integerFormat = new Intl.NumberFormat("fr-FR");

/** Entier avec séparateur de milliers, ex. « 12 300 ». */
export function formatInteger(value: number): string {
  return integerFormat.format(value);
}

const monthFormat = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

/** `AAAA-MM` → « Décembre 2026 » (majuscule : le mois ouvre une ligne de tableau). */
export function formatMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  const label = monthFormat.format(new Date(Date.UTC(year ?? 1970, (m ?? 1) - 1, 1)));
  return label.charAt(0).toUpperCase() + label.slice(1);
}
