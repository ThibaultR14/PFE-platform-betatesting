import type { ResourceKind } from "@microbeta/db";

/*
 * Documents d'un micro-test (#83) envoyés dans Discord (#84) : les fichiers en pièces jointes,
 * les liens en boutons. Ce qui ne tient pas dans les limites de Discord passe par la page web
 * testeur, qui affiche aussi tous les documents.
 */

/**
 * Total des pièces jointes d'un message. Discord accepte 20 Mio par fichier, mais sa limite par
 * requête n'est pas documentée : on reste prudent, car un envoi refusé serait retenté en boucle.
 * Les fichiers font au plus 4 Mo (`RESOURCE_LIMITS`) : au moins deux partent toujours.
 */
export const ATTACHMENTS_BYTES_MAX = 8 * 1024 * 1024;
/** Pièces jointes par message, limite Discord. */
export const ATTACHMENTS_COUNT_MAX = 10;
/** Adresse d'un bouton lien, limite Discord. */
export const LINK_BUTTON_URL_MAX = 512;

/** Ce que l'envoi a besoin de savoir d'un document : jamais son contenu (lu à part, au dernier moment). */
export interface ResourceView {
  id: string;
  kind: ResourceKind;
  label: string;
  url: string | null;
  fileName: string | null;
  sizeBytes: number | null;
}

export interface DocumentButton {
  label: string;
  url: string;
}

export interface DocumentPlan {
  /** Fichiers à joindre au message, dans l'ordre des documents. */
  attachments: { resourceId: string; fileName: string }[];
  /** Boutons lien, dans l'ordre des documents. */
  buttons: DocumentButton[];
  /** Libellés des documents qui ne peuvent partir ni en pièce jointe ni en bouton (sans lien web). */
  unavailable: string[];
}

/**
 * Répartit les documents (déjà triés) :
 * - un fichier part en pièce jointe tant que le total et le nombre restent dans les limites,
 *   sinon en bouton vers sa route signée de la page web (`<page>/documents/<id>`) ;
 * - un lien part en bouton, ou en bouton vers la page web si son adresse est trop longue ;
 * - sans page web (`testerPage` à `null`), ce qui ne peut pas partir est cité par son libellé.
 */
export function planDocuments(
  resources: readonly ResourceView[],
  testerPage: string | null,
): DocumentPlan {
  const plan: DocumentPlan = { attachments: [], buttons: [], unavailable: [] };
  let bytes = 0;

  const viaWeb = (label: string, url: string | null) => {
    if (url && url.length <= LINK_BUTTON_URL_MAX) plan.buttons.push({ label, url });
    else plan.unavailable.push(label);
  };

  for (const resource of resources) {
    const { id, label, url, fileName, sizeBytes } = resource;
    if (resource.kind === "LINK") {
      if (url && url.length <= LINK_BUTTON_URL_MAX) plan.buttons.push({ label, url });
      else viaWeb(label, testerPage);
      continue;
    }
    const fits =
      fileName !== null &&
      sizeBytes !== null &&
      plan.attachments.length < ATTACHMENTS_COUNT_MAX &&
      bytes + sizeBytes <= ATTACHMENTS_BYTES_MAX;
    if (fits) {
      plan.attachments.push({ resourceId: id, fileName });
      bytes += sizeBytes;
    } else {
      viaWeb(label, testerPage && `${testerPage}/documents/${id}`);
    }
  }
  return plan;
}
