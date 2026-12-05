import { describe, expect, it } from "vitest";
import {
  CSV_BOM,
  answerExportRows,
  csvCell,
  exportFileName,
  toCsv,
  type ExportAnswer,
  type ExportLabels,
} from "./csv";

describe("csvCell", () => {
  it("laisse tel quel un texte simple et les nombres", () => {
    expect(csvCell("Très bien")).toBe("Très bien");
    expect(csvCell(4)).toBe("4");
    expect(csvCell(-2)).toBe("-2");
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it('met entre guillemets ce qui contient ; " ou un retour à la ligne, guillemets doublés', () => {
    expect(csvCell("Lent; confus")).toBe('"Lent; confus"');
    expect(csvCell('Le bouton "Valider"')).toBe('"Le bouton ""Valider"""');
    expect(csvCell("Ligne 1\nLigne 2")).toBe('"Ligne 1\nLigne 2"');
    expect(csvCell("a\r\nb")).toBe('"a\r\nb"');
    expect(csvCell(" espace au bord ")).toBe('" espace au bord "');
  });

  it("laisse les virgules sans guillemets (le séparateur est ;)", () => {
    expect(csvCell("3,5 sur 5, bof")).toBe("3,5 sur 5, bof");
  });

  it.each(["=1+1", "+33 6 12", "-pas mal", "@SOMME(A1)", '=HYPERLINK("http://x")'])(
    "neutralise une formule : %s",
    (formula) => {
      const cell = csvCell(formula);
      expect(cell.replace(/^"/, "").startsWith("'")).toBe(true);
    },
  );

  it("neutralise une formule qui contient aussi des guillemets", () => {
    expect(csvCell('=CMD("calc")')).toBe(`"'=CMD(""calc"")"`);
  });
});

describe("toCsv", () => {
  it("commence par le BOM UTF-8, sépare par ; et termine chaque ligne par CRLF", () => {
    const csv = toCsv([
      ["Testeur", "Réponse"],
      ["Chloé", "Génial; vraiment"],
    ]);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    expect(csv).toBe(`${CSV_BOM}Testeur;Réponse\r\nChloé;"Génial; vraiment"\r\n`);
  });

  it("garde un retour à la ligne dans une cellule sans casser la ligne", () => {
    const csv = toCsv([["a", "b\nc", "d"]]);
    expect(csv.slice(1)).toBe('a;"b\nc";d\r\n');
  });
});

const LABELS: ExportLabels = {
  headers: [
    "Testeur",
    "Micro-test",
    "Question",
    "Type",
    "Version",
    "Réponse",
    "Passée",
    "Canal",
    "Date",
  ],
  types: {
    TEXT: "Texte libre",
    RATING: "Note",
    SINGLE: "Choix unique",
    MULTI: "Choix multiple",
    YESNO: "Oui / Non",
  },
  yes: "Oui",
  no: "Non",
  skippedYes: "oui",
  channels: { DISCORD: "Discord", WEB: "Web" },
  formatDate: (d) => d.toISOString().slice(0, 16).replace("T", " "),
};

const snap = (type: string, prompt: string, version = 1) => ({
  type,
  prompt,
  options: null,
  version,
});
const answer = (over: Partial<ExportAnswer>): ExportAnswer => ({
  testerName: "Alice",
  microTestPosition: 0,
  microTestTitle: "Inscription",
  questionPosition: 0,
  questionSnapshot: snap("TEXT", "Une remarque ?"),
  value: "RAS",
  channel: "DISCORD",
  createdAt: new Date("2026-12-05T10:00:00Z"),
  ...over,
});

describe("answerExportRows", () => {
  it("une ligne par réponse, avec la question telle que posée", () => {
    const rows = answerExportRows(
      [
        answer({
          questionSnapshot: snap("RATING", "Facile ? (v1)", 1),
          value: 4,
          questionPosition: 1,
        }),
        answer({
          questionSnapshot: snap("YESNO", "Recommanderiez-vous ?"),
          value: true,
          questionPosition: 2,
        }),
        answer({
          questionSnapshot: snap("YESNO", "Recommanderiez-vous ?"),
          value: false,
          questionPosition: 2,
          testerName: "Bob",
          channel: "WEB",
        }),
        answer({
          questionSnapshot: snap("MULTI", "Gênes ?", 2),
          value: ["Lent", "Confus"],
          questionPosition: 3,
        }),
        answer({ value: null }),
      ],
      LABELS,
    );
    expect(rows).toEqual([
      [...LABELS.headers],
      [
        "Alice",
        "Inscription",
        "Une remarque ?",
        "Texte libre",
        1,
        "",
        "oui",
        "Discord",
        "2026-12-05 10:00",
      ],
      ["Alice", "Inscription", "Facile ? (v1)", "Note", 1, 4, "", "Discord", "2026-12-05 10:00"],
      [
        "Alice",
        "Inscription",
        "Recommanderiez-vous ?",
        "Oui / Non",
        1,
        "Oui",
        "",
        "Discord",
        "2026-12-05 10:00",
      ],
      [
        "Bob",
        "Inscription",
        "Recommanderiez-vous ?",
        "Oui / Non",
        1,
        "Non",
        "",
        "Web",
        "2026-12-05 10:00",
      ],
      [
        "Alice",
        "Inscription",
        "Gênes ?",
        "Choix multiple",
        2,
        "Lent | Confus",
        "",
        "Discord",
        "2026-12-05 10:00",
      ],
    ]);
  });

  it("trie par micro-test, question, puis date", () => {
    const rows = answerExportRows(
      [
        answer({ microTestPosition: 1, microTestTitle: "B", value: "3" }),
        answer({ microTestPosition: 0, value: "2", createdAt: new Date("2026-12-06T00:00:00Z") }),
        answer({ microTestPosition: 0, value: "1" }),
      ],
      LABELS,
    );
    expect(rows.slice(1).map((r) => r[5])).toEqual(["1", "2", "3"]);
  });

  it("le fichier complet s'ouvre avec les bonnes colonnes", () => {
    const csv = toCsv(answerExportRows([answer({ value: "=1+1; ok" })], LABELS));
    const [, line] = csv.slice(1).split("\r\n");
    expect(line).toBe(
      `Alice;Inscription;Une remarque ?;Texte libre;1;"'=1+1; ok";;Discord;2026-12-05 10:00`,
    );
  });
});

describe("exportFileName", () => {
  it("donne un nom ASCII sans accents ni espaces", () => {
    expect(exportFileName("Appli de covoiturage étudiant !", "2026-12-05")).toBe(
      "reponses-appli-de-covoiturage-etudiant-2026-12-05.csv",
    );
    expect(exportFileName("🚗", "2026-12-05")).toBe("reponses-campagne-2026-12-05.csv");
  });
});
