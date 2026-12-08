import "server-only";
import {
  RESOURCE_LIMITS,
  isResourceFileType,
  reorderedPositions,
  verifyTesterLink,
  type ResourceFileInput,
  type ResourceFileType,
  type ResourceLinkInput,
} from "@microbeta/core";
import type { Prisma } from "@microbeta/db";
import { getPrisma } from "@microbeta/db";

/*
 * Documents d'un micro-test (#83) : liens et fichiers joints par le porteur. Le contenu d'un
 * fichier est dans `MicroTestFile`, lu seulement pour le servir. Côté porteur, chaque fonction
 * prend l'id du porteur connecté et ne touche qu'aux micro-tests actifs de ses campagnes.
 */

type Tx = Prisma.TransactionClient;

export const RESOURCE_SELECT = {
  id: true,
  kind: true,
  label: true,
  url: true,
  fileName: true,
  mimeType: true,
  sizeBytes: true,
} as const satisfies Prisma.MicroTestResourceSelect;

export type ResourceRow = Prisma.MicroTestResourceGetPayload<{ select: typeof RESOURCE_SELECT }>;

/** Ordre d'affichage des documents d'un micro-test. */
export const RESOURCE_ORDER: Prisma.MicroTestResourceOrderByWithRelationInput[] = [
  { position: "asc" },
  { createdAt: "asc" },
];

export type AddResourceResult =
  { status: "added"; id: string } | { status: "notFound" | "tooMany" };

/**
 * Verrouille le micro-test actif du porteur (deux ajouts simultanés ne dépassent pas la limite)
 * et renvoie la prochaine position, ou la raison du refus.
 */
async function nextPosition(
  tx: Tx,
  ownerId: string,
  microTestId: string,
): Promise<{ position: number } | { status: "notFound" | "tooMany" }> {
  const owned = await tx.microTest.findFirst({
    where: { id: microTestId, archivedAt: null, campaign: { ownerId } },
    select: { id: true },
  });
  if (!owned) return { status: "notFound" };
  await tx.$queryRaw`SELECT id FROM "MicroTest" WHERE id = ${microTestId} FOR UPDATE`;
  const { _count, _max } = await tx.microTestResource.aggregate({
    where: { microTestId },
    _count: true,
    _max: { position: true },
  });
  if (_count >= RESOURCE_LIMITS.perMicroTestMax) return { status: "tooMany" };
  return { position: (_max.position ?? -1) + 1 };
}

/** Ajoute un lien à la fin des documents du micro-test. */
export async function addLinkResource(
  ownerId: string,
  microTestId: string,
  input: ResourceLinkInput,
): Promise<AddResourceResult> {
  return getPrisma().$transaction(async (tx) => {
    const next = await nextPosition(tx, ownerId, microTestId);
    if ("status" in next) return next;
    const { id } = await tx.microTestResource.create({
      data: {
        microTestId,
        position: next.position,
        kind: "LINK",
        label: input.label,
        url: input.url,
      },
      select: { id: true },
    });
    return { status: "added", id };
  });
}

/** Ajoute un fichier (déjà vérifié par `core.parseResourceFile`) à la fin des documents. */
export async function addFileResource(
  ownerId: string,
  microTestId: string,
  input: ResourceFileInput,
  bytes: Uint8Array<ArrayBuffer>,
): Promise<AddResourceResult> {
  return getPrisma().$transaction(async (tx) => {
    const next = await nextPosition(tx, ownerId, microTestId);
    if ("status" in next) return next;
    const { id } = await tx.microTestResource.create({
      data: {
        microTestId,
        position: next.position,
        kind: "FILE",
        label: input.label,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        file: { create: { data: bytes } },
      },
      select: { id: true },
    });
    return { status: "added", id };
  });
}

/** Retire un document (et son fichier) d'un micro-test actif du porteur. */
export async function removeResource(ownerId: string, resourceId: string): Promise<boolean> {
  const { count } = await getPrisma().microTestResource.deleteMany({
    where: { id: resourceId, microTest: { archivedAt: null, campaign: { ownerId } } },
  });
  return count > 0;
}

/** Range les documents dans l'ordre demandé (tous les documents actuels, une fois chacun). */
export async function reorderResources(
  ownerId: string,
  microTestId: string,
  orderedIds: string[],
): Promise<boolean> {
  return getPrisma().$transaction(async (tx) => {
    const owned = await tx.microTest.findFirst({
      where: { id: microTestId, archivedAt: null, campaign: { ownerId } },
      select: { resources: { select: { id: true } } },
    });
    if (!owned) return false;
    const positions = reorderedPositions(
      owned.resources.map((r) => r.id),
      orderedIds,
    );
    if (!positions) return false;
    for (const { id, position } of positions) {
      await tx.microTestResource.update({ where: { id }, data: { position } });
    }
    return true;
  });
}

export interface ServedFile {
  fileName: string;
  mimeType: ResourceFileType;
  data: Uint8Array<ArrayBuffer>;
}

const FILE_SELECT = {
  kind: true,
  fileName: true,
  mimeType: true,
  microTestId: true,
  file: { select: { data: true } },
} as const satisfies Prisma.MicroTestResourceSelect;

function served(
  row: Prisma.MicroTestResourceGetPayload<{ select: typeof FILE_SELECT }> | null,
): ServedFile | null {
  if (!row || row.kind !== "FILE" || !row.file || !row.mimeType) return null;
  // Le type a été vérifié à l'envoi ; on le revérifie pour ne jamais servir autre chose.
  if (!isResourceFileType(row.mimeType)) return null;
  return { fileName: row.fileName ?? "document", mimeType: row.mimeType, data: row.file.data };
}

/** Un fichier d'une campagne du porteur (micro-test actif ou archivé), ou `null`. */
export async function ownerResourceFile(
  ownerId: string,
  campaignId: string,
  resourceId: string,
): Promise<ServedFile | null> {
  return served(
    await getPrisma().microTestResource.findFirst({
      where: { id: resourceId, microTest: { campaignId, campaign: { ownerId } } },
      select: FILE_SELECT,
    }),
  );
}

/**
 * Un fichier pour le testeur du lien signé : seulement un document du micro-test de son
 * assignment, déjà envoyé, et s'il ne s'est pas désinscrit. Sinon `null`, sans détail.
 */
export async function testerResourceFile(
  token: string,
  secret: string,
  resourceId: string,
  now: Date = new Date(),
): Promise<ServedFile | null> {
  const claims = await verifyTesterLink(token, secret, now);
  if (!claims) return null;
  const prisma = getPrisma();
  const assignment = await prisma.assignment.findUnique({
    where: { id: claims.assignmentId },
    select: {
      testerId: true,
      status: true,
      microTestId: true,
      tester: { select: { status: true } },
    },
  });
  if (
    !assignment ||
    assignment.testerId !== claims.testerId ||
    assignment.tester.status === "OPTED_OUT" ||
    assignment.status === "SCHEDULED"
  ) {
    return null;
  }
  return served(
    await prisma.microTestResource.findFirst({
      where: { id: resourceId, microTestId: assignment.microTestId },
      select: FILE_SELECT,
    }),
  );
}

/**
 * Réponse HTTP d'un fichier joint : affiché dans le navigateur (PDF, image), avec son type
 * vérifié et jamais deviné (`nosniff`), jamais en cache partagé. Les images sont en plus isolées
 * du site (`sandbox`) ; pas les PDF, que Chrome refuse alors d'afficher (leur lecteur n'exécute
 * pas de script de la page).
 */
export function fileResponse(file: ServedFile | null): Response {
  if (!file) return new Response(null, { status: 404 });
  const ascii = file.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/[";\\]/g, "_");
  return new Response(file.data, {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(file.data.byteLength),
      "Content-Disposition": `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      ...(file.mimeType === "application/pdf"
        ? {}
        : { "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'" }),
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
