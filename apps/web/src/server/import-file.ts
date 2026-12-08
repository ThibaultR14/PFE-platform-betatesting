import "server-only";
import {
  IMPORT_LIMITS,
  importFileKind,
  normalizeImportText,
  type ImportFileKind,
} from "@microbeta/core";
import { unzipSync } from "fflate";

/*
 * Lecture d'un plan de test déposé par le porteur (#76) : le texte est extrait en mémoire, puis
 * le fichier est oublié (rien n'est écrit sur disque ni en base). Formats : core.importFileKind.
 */

export type ExtractOutcome =
  | { status: "ok"; kind: ImportFileKind; text: string; truncated: boolean }
  | { status: "unsupported" | "tooLarge" | "empty" | "unreadable" };

/** Ce qu'il faut d'un fichier reçu (`File` d'un formulaire, ou équivalent dans les tests). */
export interface UploadedFile {
  name: string;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** Taille décompressée maximale d'un fichier interne d'un .xlsx (protection contre les bombes zip). */
const XLSX_PART_MAX = 20 * 1024 * 1024;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code =
        entity[1]?.toLowerCase() === "x"
          ? parseInt(entity.slice(2), 16)
          : parseInt(entity.slice(1));
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity] ?? match;
  });
}

/** Texte des balises <t> d'un fragment XML (texte riche Excel découpé en plusieurs morceaux). */
function xmlText(fragment: string): string {
  return [...fragment.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((match) => decodeXml(match[1] ?? ""))
    .join("");
}

const sheetNumber = (path: string) => Number(path.match(/sheet(\d+)\.xml$/)?.[1] ?? 0);

/**
 * Texte d'un classeur .xlsx : une section par feuille, une ligne par rangée, cellules séparées
 * par « | ». Lit seulement les chaînes partagées, la liste des feuilles et les feuilles.
 */
export function xlsxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes, {
    filter: (file) =>
      file.originalSize <= XLSX_PART_MAX &&
      (file.name === "xl/sharedStrings.xml" ||
        file.name === "xl/workbook.xml" ||
        /^xl\/worksheets\/sheet\d+\.xml$/.test(file.name)),
  });
  const decoder = new TextDecoder();
  const read = (name: string) => (files[name] ? decoder.decode(files[name]) : "");

  const shared = [...read("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    xmlText(m[1] ?? ""),
  );
  const sheetNames = [...read("xl/workbook.xml").matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map(
    (m) => decodeXml(m[1] ?? ""),
  );

  const sheets = Object.keys(files)
    .filter((name) => name.startsWith("xl/worksheets/"))
    .sort((a, b) => sheetNumber(a) - sheetNumber(b));

  return sheets
    .map((path, index) => {
      const rows = [...read(path).matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) =>
        [...(row[1] ?? "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
          .map(([, attributes = "", content = ""]) => {
            const type = attributes.match(/\bt="([^"]+)"/)?.[1];
            if (type === "inlineStr") return xmlText(content);
            const value = decodeXml(content.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "");
            if (type === "s") return shared[Number(value)] ?? "";
            if (type === "b") return value === "1" ? "VRAI" : "FAUX";
            return value;
          })
          .map((cell) => cell.replace(/\s+/g, " ").trim())
          .filter((cell) => cell !== "")
          .join(" | "),
      );
      const name = sheetNames[index] ?? `Feuille ${index + 1}`;
      return [`## Feuille : ${name}`, ...rows.filter((row) => row !== "")].join("\n");
    })
    .join("\n\n");
}

/** CSV ou texte : UTF-8, ou Windows-1252 (export Excel sous Windows) s'il n'est pas valide. */
export function plainText(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

async function docxText(bytes: Uint8Array): Promise<string> {
  const mammoth = await import("mammoth");
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
  return value;
}

async function pdfText(bytes: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text;
}

/** Lit le fichier déposé et renvoie son texte, ramené aux limites de l'import. */
export async function extractImportText(file: UploadedFile): Promise<ExtractOutcome> {
  const kind = importFileKind(file.name);
  if (!kind) return { status: "unsupported" };
  if (file.size > IMPORT_LIMITS.fileBytesMax) return { status: "tooLarge" };
  if (file.size === 0) return { status: "empty" };

  let raw: string;
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    raw =
      kind === "xlsx"
        ? xlsxText(bytes)
        : kind === "docx"
          ? await docxText(bytes)
          : kind === "pdf"
            ? await pdfText(bytes)
            : plainText(bytes);
  } catch (error) {
    // Fichier corrompu, protégé par mot de passe, ou qui n'est pas du format annoncé.
    console.error(`[import] lecture de « ${file.name} » impossible`, error);
    return { status: "unreadable" };
  }

  const { text, truncated } = normalizeImportText(raw);
  // Un PDF scanné (images sans texte) ou un tableur vide n'apporte rien à l'IA.
  if (text.replace(/[#:|\s-]|Feuille/g, "").length < 10) return { status: "empty" };
  return { status: "ok", kind, text, truncated };
}
