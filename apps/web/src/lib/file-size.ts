import { t } from "@microbeta/i18n";

const number = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** Taille lisible d'un fichier : « 320 Ko », « 1,5 Mo ». */
export function formatFileSize(bytes: number): string {
  const kb = bytes / 1024;
  if (kb < 1024)
    return t("web.resources.size.kb", { value: number.format(Math.max(1, Math.round(kb))) });
  return t("web.resources.size.mb", { value: number.format(kb / 1024) });
}
