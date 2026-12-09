import { RESOURCE_LIMITS } from "@microbeta/core";
import { describe, expect, it } from "vitest";
import {
  ATTACHMENTS_BYTES_MAX,
  ATTACHMENTS_COUNT_MAX,
  LINK_BUTTON_URL_MAX,
  planDocuments,
  type ResourceView,
} from "./documents";

const PAGE = "https://microbeta.app/t/jeton";
const MB = 1024 * 1024;

const link = (id: string, url: string, label = `Lien ${id}`): ResourceView => ({
  id,
  kind: "LINK",
  label,
  url,
  fileName: null,
  sizeBytes: null,
});

const file = (id: string, sizeBytes: number, label = `Fichier ${id}`): ResourceView => ({
  id,
  kind: "FILE",
  label,
  url: null,
  fileName: `${id}.pdf`,
  sizeBytes,
});

describe("planDocuments", () => {
  it("un lien en bouton, un fichier en pièce jointe", () => {
    expect(
      planDocuments([link("l1", "https://figma.com/maquette", "Maquette"), file("f1", MB)], PAGE),
    ).toEqual({
      attachments: [{ resourceId: "f1", fileName: "f1.pdf" }],
      buttons: [{ label: "Maquette", url: "https://figma.com/maquette" }],
      unavailable: [],
    });
  });

  it("garde l'ordre des documents", () => {
    const plan = planDocuments(
      [file("f1", 10), link("l1", "https://a.fr"), file("f2", 10), link("l2", "https://b.fr")],
      PAGE,
    );
    expect(plan.attachments.map((a) => a.resourceId)).toEqual(["f1", "f2"]);
    expect(plan.buttons.map((b) => b.url)).toEqual(["https://a.fr", "https://b.fr"]);
  });

  it("au-delà du budget, un fichier passe en bouton vers sa route signée", () => {
    const size = RESOURCE_LIMITS.fileBytesMax;
    const plan = planDocuments([file("f1", size), file("f2", size), file("f3", size)], PAGE);
    expect(2 * size).toBeLessThanOrEqual(ATTACHMENTS_BYTES_MAX);
    expect(plan.attachments.map((a) => a.resourceId)).toEqual(["f1", "f2"]);
    expect(plan.buttons).toEqual([{ label: "Fichier f3", url: `${PAGE}/documents/f3` }]);
  });

  it("un petit fichier après un gros qui ne tient pas part quand même en pièce jointe", () => {
    const plan = planDocuments(
      [file("f1", 3 * MB), file("f2", 4 * MB), file("f3", 4 * MB), file("f4", MB)],
      PAGE,
    );
    expect(plan.attachments.map((a) => a.resourceId)).toEqual(["f1", "f2", "f4"]);
    expect(plan.buttons.map((b) => b.url)).toEqual([`${PAGE}/documents/f3`]);
  });

  it(`au plus ${ATTACHMENTS_COUNT_MAX} pièces jointes`, () => {
    const files = Array.from({ length: ATTACHMENTS_COUNT_MAX + 1 }, (_, i) => file(`f${i}`, 10));
    const plan = planDocuments(files, PAGE);
    expect(plan.attachments).toHaveLength(ATTACHMENTS_COUNT_MAX);
    expect(plan.buttons).toEqual([
      {
        label: `Fichier f${ATTACHMENTS_COUNT_MAX}`,
        url: `${PAGE}/documents/f${ATTACHMENTS_COUNT_MAX}`,
      },
    ]);
  });

  it("une adresse trop longue pour un bouton renvoie vers la page web", () => {
    const long = `https://docs.google.com/${"a".repeat(LINK_BUTTON_URL_MAX)}`;
    const exact = `https://a.fr/${"b".repeat(LINK_BUTTON_URL_MAX - 13)}`;
    expect(exact).toHaveLength(LINK_BUTTON_URL_MAX);
    const plan = planDocuments([link("l1", long, "Cahier"), link("l2", exact)], PAGE);
    expect(plan.buttons).toEqual([
      { label: "Cahier", url: PAGE },
      { label: "Lien l2", url: exact },
    ]);
  });

  it("sans page web, ce qui ne peut pas partir est cité par son libellé", () => {
    const long = `https://a.fr/${"x".repeat(LINK_BUTTON_URL_MAX)}`;
    const plan = planDocuments(
      [
        link("l1", "https://a.fr"),
        link("l2", long, "Cahier"),
        file("f1", 4 * MB),
        file("f2", 4 * MB),
        file("f3", 4 * MB, "Annexe"),
      ],
      null,
    );
    expect(plan.buttons).toEqual([{ label: "Lien l1", url: "https://a.fr" }]);
    expect(plan.attachments).toHaveLength(2);
    expect(plan.unavailable).toEqual(["Cahier", "Annexe"]);
  });

  it("un fichier sans nom ni taille n'est pas joint", () => {
    const broken: ResourceView = { ...file("f1", 10), fileName: null };
    const unsized: ResourceView = { ...file("f2", 10), sizeBytes: null };
    const plan = planDocuments([broken, unsized], PAGE);
    expect(plan.attachments).toEqual([]);
    expect(plan.buttons.map((b) => b.url)).toEqual([
      `${PAGE}/documents/f1`,
      `${PAGE}/documents/f2`,
    ]);
  });

  it("aucun document : rien à envoyer", () => {
    expect(planDocuments([], PAGE)).toEqual({ attachments: [], buttons: [], unavailable: [] });
  });
});
