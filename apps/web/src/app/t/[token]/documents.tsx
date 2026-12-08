import { isResourceFileType, TESTER_PAGE_PATH } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ExternalLinkIcon, FileIcon, LinkIcon } from "lucide-react";
import { formatFileSize } from "@/lib/file-size";
import type { ResourceRow } from "@/server/resources";

/** Ce qui s'affiche sous le libellé : « Lien », ou « Fichier PDF, 320 Ko ». */
function details(resource: ResourceRow): string {
  if (resource.kind === "LINK" || !resource.mimeType || !isResourceFileType(resource.mimeType)) {
    return t("web.testerPage.documentLink");
  }
  return t("web.testerPage.documentFile", {
    type: t(`web.resources.types.${resource.mimeType}`),
    size: formatFileSize(resource.sizeBytes ?? 0),
  });
}

/** Documents du micro-test (#83) : liens, et fichiers servis à ce seul lien signé. */
export function Documents({ token, resources }: { token: string; resources: ResourceRow[] }) {
  return (
    <section
      className="flex flex-col gap-2 rounded-lg border bg-card px-4 py-3"
      aria-labelledby="documents-title"
      data-testid="tester-documents"
    >
      <h2 id="documents-title" className="text-sm font-medium">
        {t("web.testerPage.documents")}
      </h2>
      <ul className="flex flex-col gap-1">
        {resources.map((resource) => {
          const Icon = resource.kind === "LINK" ? LinkIcon : FileIcon;
          const href =
            resource.kind === "LINK"
              ? (resource.url ?? "#")
              : `${TESTER_PAGE_PATH}/${encodeURIComponent(token)}/documents/${resource.id}`;
          return (
            <li key={resource.id}>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted"
              >
                <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium text-primary-text group-hover:underline">
                    {resource.label}
                  </span>
                  <span className="text-xs text-muted-foreground">{details(resource)}</span>
                </span>
                <ExternalLinkIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
