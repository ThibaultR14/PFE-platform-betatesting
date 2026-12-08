/*
 * Documents d'un micro-test (#83) : un lien (maquette, Google Doc, page à tester) ou un fichier
 * joint par le porteur (PDF, image), donnés au testeur avec le micro-test. Les fichiers sont
 * stockés dans Postgres : leur taille et leur type sont donc limités ici.
 */

export const RESOURCE_LIMITS = {
  /** Documents par micro-test, liens et fichiers confondus. */
  perMicroTestMax: 10,
  labelMax: 120,
  urlMax: 2_000,
  /** Sous la limite de 4,5 Mo du corps des requêtes sur Vercel, comme l'import. */
  fileBytesMax: 4 * 1024 * 1024,
} as const;

/** Types de fichiers acceptés, reconnus à la signature du contenu (jamais à l'extension). */
export const RESOURCE_FILE_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
] as const;

export type ResourceFileType = (typeof RESOURCE_FILE_TYPES)[number];

/** Pour l'attribut `accept` du champ fichier (un confort : le serveur vérifie le contenu). */
export const RESOURCE_ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp";

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b);

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/** Type réel d'un fichier d'après ses premiers octets, ou `null` s'il n'est pas accepté. */
export function detectResourceFileType(bytes: Uint8Array): ResourceFileType | null {
  if (startsWith(bytes, ascii("%PDF-"))) return "application/pdf";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp";
  return null;
}

export type ResourceError =
  | "labelTooLong"
  | "urlRequired"
  | "urlInvalid"
  | "urlTooLong"
  | "fileRequired"
  | "fileTooLarge"
  | "fileType"
  | "tooMany";

export interface ResourceLinkInput {
  label: string;
  url: string;
}

export type ParsedResource<T> = { ok: true; value: T } | { ok: false; error: ResourceError };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Libellé affiché : celui saisi, sinon `fallback` (l'adresse ou le nom du fichier), coupé. */
function resourceLabel(raw: unknown, fallback: string): ParsedResource<string> {
  const label = text(raw);
  if (label.length > RESOURCE_LIMITS.labelMax) return { ok: false, error: "labelTooLong" };
  return { ok: true, value: label || fallback.slice(0, RESOURCE_LIMITS.labelMax) };
}

/** Vérifie un lien saisi : adresse `http(s)` complète, libellé facultatif. */
export function parseResourceLink(raw: {
  label?: unknown;
  url?: unknown;
}): ParsedResource<ResourceLinkInput> {
  const input = text(raw.url);
  if (!input) return { ok: false, error: "urlRequired" };
  if (input.length > RESOURCE_LIMITS.urlMax) return { ok: false, error: "urlTooLong" };
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return { ok: false, error: "urlInvalid" };
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || !url.hostname) {
    return { ok: false, error: "urlInvalid" };
  }
  const label = resourceLabel(raw.label, url.hostname + (url.pathname === "/" ? "" : url.pathname));
  return label.ok ? { ok: true, value: { label: label.value, url: url.href } } : label;
}

export interface ResourceFileInput {
  label: string;
  fileName: string;
  mimeType: ResourceFileType;
  sizeBytes: number;
}

/** Nom de fichier sûr pour un en-tête `Content-Disposition` : sans chemin ni caractère de contrôle. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = base.replace(/[\p{Cc}"]/gu, "").trim();
  return clean.slice(0, 200) || "document";
}

/** Vérifie un fichier déposé : taille, type réel (signature), libellé facultatif. */
export function parseResourceFile(raw: {
  label?: unknown;
  fileName: string;
  bytes: Uint8Array;
}): ParsedResource<ResourceFileInput> {
  if (raw.bytes.length === 0) return { ok: false, error: "fileRequired" };
  if (raw.bytes.length > RESOURCE_LIMITS.fileBytesMax) return { ok: false, error: "fileTooLarge" };
  const mimeType = detectResourceFileType(raw.bytes);
  if (!mimeType) return { ok: false, error: "fileType" };
  const fileName = safeFileName(raw.fileName);
  const label = resourceLabel(raw.label, fileName);
  return label.ok
    ? { ok: true, value: { label: label.value, fileName, mimeType, sizeBytes: raw.bytes.length } }
    : label;
}

/** Un fichier qui s'affiche dans le navigateur (PDF, image) ; tous les types acceptés le sont. */
export function isResourceFileType(value: string): value is ResourceFileType {
  return (RESOURCE_FILE_TYPES as readonly string[]).includes(value);
}
