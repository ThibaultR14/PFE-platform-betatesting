import { describe, expect, it } from "vitest";
import { IMPORT_ACCEPT, IMPORT_LIMITS, importFileKind, normalizeImportText } from "./corpus-import";

describe("importFileKind", () => {
  it("reconnaît les formats acceptés, sans tenir compte de la casse", () => {
    expect(importFileKind("plan de test.XLSX")).toBe("xlsx");
    expect(importFileKind("questions.csv")).toBe("csv");
    expect(importFileKind("protocole.docx")).toBe("docx");
    expect(importFileKind("plan.pdf")).toBe("pdf");
    expect(importFileKind("notes.txt")).toBe("text");
    expect(importFileKind("README.md")).toBe("text");
  });

  it("refuse les anciens formats et les fichiers sans extension", () => {
    expect(importFileKind("plan.xls")).toBeNull();
    expect(importFileKind("plan.doc")).toBeNull();
    expect(importFileKind("plan.odt")).toBeNull();
    expect(importFileKind("plan")).toBeNull();
  });

  it("liste les extensions pour le champ fichier", () => {
    expect(IMPORT_ACCEPT).toBe(".xlsx,.csv,.docx,.pdf,.txt,.md");
  });
});

describe("normalizeImportText", () => {
  it("nettoie les fins de ligne et les lignes vides en trop", () => {
    expect(normalizeImportText("  Q1 \r\nQ2\r\n\r\n\r\n\r\nQ3  ")).toEqual({
      text: "Q1\nQ2\n\nQ3",
      truncated: false,
    });
  });

  it("coupe un texte trop long et le signale", () => {
    const result = normalizeImportText("x".repeat(IMPORT_LIMITS.textCharsMax + 10));
    expect(result.truncated).toBe(true);
    expect(result.text).toHaveLength(IMPORT_LIMITS.textCharsMax);
  });
});
