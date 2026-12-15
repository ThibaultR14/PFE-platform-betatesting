import { t } from "@microbeta/i18n";
import type { EmailContent } from "./sender";

/** Un morceau d'email, dans l'ordre d'affichage. Les textes ne sont pas échappés ici. */
export type EmailBlock =
  | { type: "text"; text: string }
  /** Texte écrit par quelqu'un (porteur, testeur), présenté comme une citation. */
  | { type: "quote"; text: string }
  | { type: "button"; label: string; url: string }
  | { type: "links"; title: string; links: readonly { label: string; url: string }[] };

export interface EmailDraft {
  subject: string;
  blocks: readonly (EmailBlock | null)[];
  /** Petites lignes en bas : pourquoi cet email, confidentialité. */
  footer: readonly string[];
}

/** Un sujet plus long est coupé par toutes les messageries. */
const SUBJECT_MAX = 150;

/**
 * Met un email en forme, en texte brut et en HTML. Le HTML reste simple (styles en ligne, une
 * colonne, aucune image) : c'est ce que toutes les messageries affichent de la même façon.
 * Couleurs : `docs/design.md`, thème clair.
 */
export function renderEmail({ subject, blocks, footer }: EmailDraft): EmailContent {
  const shown = blocks.filter((block) => block !== null);
  return {
    subject: oneLine(subject),
    text: [...shown.map(blockText), footer.join("\n")].join("\n\n"),
    html: page(shown.map(blockHtml).join("\n"), footer.map(escapeHtml).join("<br>")),
  };
}

function blockText(block: EmailBlock): string {
  switch (block.type) {
    case "text":
      return block.text;
    case "quote":
      return block.text
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n");
    case "button":
      return `${block.label} :\n${block.url}`;
    case "links":
      return [block.title, ...block.links.map(({ label, url }) => `- ${label} : ${url}`)].join(
        "\n",
      );
  }
}

function blockHtml(block: EmailBlock): string {
  switch (block.type) {
    case "text":
      return `<p style="margin:0 0 16px">${multiline(block.text)}</p>`;
    case "quote":
      return `<blockquote style="margin:0 0 16px;padding:4px 0 4px 12px;border-left:3px solid #E2E8F0;color:#475569">${multiline(block.text)}</blockquote>`;
    case "button":
      return `<p style="margin:24px 0"><a href="${escapeHtml(block.url)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:#4F46E5;color:#FFFFFF;font-weight:600;text-decoration:none">${escapeHtml(block.label)}</a></p>`;
    case "links":
      return `<p style="margin:0 0 8px;font-size:14px;color:#475569">${escapeHtml(block.title)}</p>
<p style="margin:0 0 16px;font-size:14px;line-height:2">${block.links
        .map(
          ({ label, url }) =>
            `<a href="${escapeHtml(url)}" style="display:inline-block;margin-right:16px;color:#4F46E5">${escapeHtml(label)}</a>`,
        )
        .join(" ")}</p>`;
  }
}

function page(content: string, footer: string): string {
  return `<!doctype html>
<html lang="fr">
<body style="margin:0;padding:24px 16px;background:#FFFFFF;color:#0F172A;font-family:Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:1.5">
<div style="max-width:560px;margin:0 auto">
<p style="margin:0 0 24px;font-size:14px;font-weight:600;color:#4F46E5">${escapeHtml(t("app.name"))}</p>
${content}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B">${footer}</p>
</div>
</body>
</html>`;
}

const multiline = (text: string): string => escapeHtml(text).replace(/\n/g, "<br>");

/** Titres, consignes et réponses viennent du porteur et du testeur : toujours échappés. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sur une ligne : un retour à la ligne n'a pas sa place dans un en-tête d'email. */
function oneLine(subject: string): string {
  const text = subject.replace(/[\s\p{Cc}]+/gu, " ").trim();
  return text.length > SUBJECT_MAX ? `${text.slice(0, SUBJECT_MAX - 1).trimEnd()}…` : text;
}
