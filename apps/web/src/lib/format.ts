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
