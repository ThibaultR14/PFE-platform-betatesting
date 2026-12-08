import { IMPORT_LIMITS } from "@microbeta/core";
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { extractImportText, plainText, xlsxText } from "./import-file";

/** Un fichier reçu, comme le `File` d'un formulaire. */
function upload(name: string, bytes: Uint8Array | string) {
  const data = typeof bytes === "string" ? strToU8(bytes) : bytes;
  return {
    name,
    size: data.byteLength,
    arrayBuffer: async () => data.slice().buffer,
  };
}

/** Classeur .xlsx minimal : deux feuilles, chaînes partagées, texte en ligne, nombre, booléen. */
function workbook() {
  return zipSync({
    "xl/workbook.xml": strToU8(
      '<workbook><sheets><sheet name="Plan &amp; tâches" sheetId="1"/><sheet name="Notes" sheetId="2"/></sheets></workbook>',
    ),
    "xl/sharedStrings.xml": strToU8(
      "<sst><si><t>Question</t></si><si><r><t>Avez-vous </t></r><r><t>trouvé l'inscription ?</t></r></si><si><t>oui/non</t></si></sst>",
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Type</t></is></c></row>' +
        '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" t="s"><v>2</v></c><c r="C2"/></row>' +
        '<row r="3"><c r="A3"><v>5</v></c><c r="B3" t="b"><v>1</v></c></row><row r="4"/></sheetData></worksheet>',
    ),
    "xl/worksheets/sheet2.xml": strToU8(
      '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Prévoir 10 min &lt;max&gt;</t></is></c></row></sheetData></worksheet>',
    ),
  });
}

/** Document .docx minimal (deux paragraphes). */
function document() {
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    "word/document.xml": strToU8(
      '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Créez un compte.</w:t></w:r></w:p><w:p><w:r><w:t>Était-ce facile ?</w:t></w:r></w:p></w:body></w:document>',
    ),
  });
}

/** PDF minimal d'une page, police standard, sans table xref (pdf.js la reconstruit). */
function pdf(text: string) {
  const stream = `BT /F1 12 Tf 10 50 Td (${text}) Tj ET`;
  return [
    "%PDF-1.4",
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj",
    `4 0 obj<</Length ${stream.length}>>stream`,
    stream,
    "endstream endobj",
    "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj",
    "trailer<</Root 1 0 R>>",
    "%%EOF",
  ].join("\n");
}

describe("xlsxText", () => {
  it("une section par feuille, une ligne par rangée, cellules séparées par « | »", () => {
    expect(xlsxText(workbook())).toBe(
      [
        "## Feuille : Plan & tâches",
        "Question | Type",
        "Avez-vous trouvé l'inscription ? | oui/non",
        "5 | VRAI",
        "",
        "## Feuille : Notes",
        "Prévoir 10 min <max>",
      ].join("\n"),
    );
  });
});

describe("plainText", () => {
  it("lit l'UTF-8, et le Windows-1252 d'un CSV exporté par Excel", () => {
    expect(plainText(strToU8("Été ; facile"))).toBe("Été ; facile");
    expect(plainText(new Uint8Array([0xc9, 0x74, 0xe9]))).toBe("Été");
  });
});

describe("extractImportText", () => {
  it("lit un CSV", async () => {
    const result = await extractImportText(
      upload("plan.csv", "Question;Type\nÉtait-ce clair ?;note"),
    );
    expect(result).toEqual({
      status: "ok",
      kind: "csv",
      text: "Question;Type\nÉtait-ce clair ?;note",
      truncated: false,
    });
  });

  it("lit un classeur Excel", async () => {
    const result = await extractImportText(upload("plan.xlsx", workbook()));
    expect(result).toMatchObject({ status: "ok", kind: "xlsx" });
    expect(result.status === "ok" && result.text).toContain("Avez-vous trouvé l'inscription ?");
  });

  it("lit un document Word", async () => {
    const result = await extractImportText(upload("protocole.docx", document()));
    expect(result).toMatchObject({ status: "ok", kind: "docx" });
    expect(result.status === "ok" && result.text).toBe("Créez un compte.\n\nÉtait-ce facile ?");
  });

  it("lit un PDF", async () => {
    const result = await extractImportText(
      upload("plan.pdf", pdf("Question PDF sur la page d accueil")),
    );
    expect(result).toMatchObject({ status: "ok", kind: "pdf" });
    expect(result.status === "ok" && result.text).toContain("Question PDF sur la page d accueil");
  });

  it("refuse les autres formats, les fichiers trop gros, vides ou illisibles", async () => {
    expect(await extractImportText(upload("plan.xls", "x"))).toEqual({ status: "unsupported" });
    const big = {
      name: "plan.csv",
      size: IMPORT_LIMITS.fileBytesMax + 1,
      arrayBuffer: async () => new ArrayBuffer(0),
    };
    expect(await extractImportText(big)).toEqual({ status: "tooLarge" });
    expect(await extractImportText(upload("plan.csv", ""))).toEqual({ status: "empty" });
    expect(await extractImportText(upload("plan.csv", " \n ; \n"))).toEqual({ status: "empty" });
    expect(await extractImportText(upload("plan.xlsx", "pas un zip"))).toEqual({
      status: "unreadable",
    });
  });

  it("coupe un texte trop long et le signale", async () => {
    const result = await extractImportText(
      upload("plan.txt", "Question ?\n".repeat(IMPORT_LIMITS.textCharsMax / 5)),
    );
    expect(result).toMatchObject({ status: "ok", truncated: true });
  });
});
