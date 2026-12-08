/*
 * Import d'un plan de test existant (#76) : formats acceptés et limites. Le fichier est lu côté
 * serveur, son texte envoyé à l'IA, puis il est jeté (rien n'est stocké).
 */

export const IMPORT_LIMITS = {
  /** Taille du fichier déposé : sous la limite de 4,5 Mo du corps des requêtes sur Vercel. */
  fileBytesMax: 4 * 1024 * 1024,
  /** Texte envoyé à l'IA (environ 4 000 tokens : tient dans les limites gratuites de Groq) ; au-delà, il est coupé et le porteur prévenu. */
  textCharsMax: 15_000,
  /** Un plan existant peut être long : plus de micro-tests qu'une génération. */
  microTestsMin: 1,
  microTestsMax: 15,
} as const;

export const IMPORT_FILE_KINDS = ["xlsx", "csv", "docx", "pdf", "text"] as const;
export type ImportFileKind = (typeof IMPORT_FILE_KINDS)[number];

const EXTENSIONS: Record<string, ImportFileKind> = {
  xlsx: "xlsx",
  csv: "csv",
  docx: "docx",
  pdf: "pdf",
  txt: "text",
  md: "text",
};

/** Extensions acceptées, pour l'attribut `accept` du champ fichier. */
export const IMPORT_ACCEPT = Object.keys(EXTENSIONS)
  .map((ext) => `.${ext}`)
  .join(",");

/** Le format d'un fichier d'après son nom, ou `null` s'il n'est pas accepté (.xls, .doc, .odt…). */
export function importFileKind(fileName: string): ImportFileKind | null {
  const ext = fileName.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  return ext ? (EXTENSIONS[ext] ?? null) : null;
}

/** Ramène le texte extrait aux limites : espaces superflus retirés, coupé s'il est trop long. */
export function normalizeImportText(text: string): { text: string; truncated: boolean } {
  const clean = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return clean.length > IMPORT_LIMITS.textCharsMax
    ? { text: clean.slice(0, IMPORT_LIMITS.textCharsMax), truncated: true }
    : { text: clean, truncated: false };
}
