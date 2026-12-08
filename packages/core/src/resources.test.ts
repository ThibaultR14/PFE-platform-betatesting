import { describe, expect, it } from "vitest";
import {
  detectResourceFileType,
  parseResourceFile,
  parseResourceLink,
  RESOURCE_LIMITS,
  safeFileName,
} from "./resources";

const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(
    parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)),
  );

const PDF = bytes("%PDF-1.7\n", [1, 2, 3]);

describe("detectResourceFileType", () => {
  it("reconnaît PDF, PNG, JPEG et WebP à leur signature", () => {
    expect(detectResourceFileType(PDF)).toBe("application/pdf");
    expect(detectResourceFileType(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe(
      "image/png",
    );
    expect(detectResourceFileType(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectResourceFileType(bytes("RIFF", [0, 0, 0, 0], "WEBPVP8 "))).toBe("image/webp");
  });

  it("refuse le reste, même avec une extension acceptée (SVG, HTML, RIFF non WebP)", () => {
    expect(detectResourceFileType(bytes("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectResourceFileType(bytes("<html>%PDF-"))).toBeNull();
    expect(detectResourceFileType(bytes("RIFF", [0, 0, 0, 0], "WAVE"))).toBeNull();
    expect(detectResourceFileType(bytes("%PD"))).toBeNull();
  });
});

describe("parseResourceLink", () => {
  it("garde une adresse http(s) et prend l'hôte comme libellé par défaut", () => {
    expect(parseResourceLink({ url: "  https://figma.com/file/abc  " })).toEqual({
      ok: true,
      value: { label: "figma.com/file/abc", url: "https://figma.com/file/abc" },
    });
    expect(parseResourceLink({ url: "http://exemple.fr", label: " Maquette " })).toEqual({
      ok: true,
      value: { label: "Maquette", url: "http://exemple.fr/" },
    });
  });

  it("refuse une adresse vide, mal formée, trop longue ou hors http(s)", () => {
    expect(parseResourceLink({ url: "" })).toEqual({ ok: false, error: "urlRequired" });
    expect(parseResourceLink({ url: "figma.com" })).toEqual({ ok: false, error: "urlInvalid" });
    expect(parseResourceLink({ url: "javascript:alert(1)" })).toEqual({
      ok: false,
      error: "urlInvalid",
    });
    expect(parseResourceLink({ url: "data:text/html,x" })).toEqual({
      ok: false,
      error: "urlInvalid",
    });
    expect(
      parseResourceLink({ url: `https://a.fr/${"x".repeat(RESOURCE_LIMITS.urlMax)}` }),
    ).toEqual({ ok: false, error: "urlTooLong" });
  });

  it("refuse un libellé trop long", () => {
    expect(
      parseResourceLink({ url: "https://a.fr", label: "x".repeat(RESOURCE_LIMITS.labelMax + 1) }),
    ).toEqual({ ok: false, error: "labelTooLong" });
  });
});

describe("parseResourceFile", () => {
  it("accepte un PDF et prend son nom comme libellé", () => {
    expect(parseResourceFile({ fileName: "C:\\docs\\guide.pdf", bytes: PDF })).toEqual({
      ok: true,
      value: {
        label: "guide.pdf",
        fileName: "guide.pdf",
        mimeType: "application/pdf",
        sizeBytes: PDF.length,
      },
    });
  });

  it("refuse un fichier vide, trop gros ou d'un autre type", () => {
    expect(parseResourceFile({ fileName: "a.pdf", bytes: new Uint8Array() })).toEqual({
      ok: false,
      error: "fileRequired",
    });
    const big = new Uint8Array(RESOURCE_LIMITS.fileBytesMax + 1);
    big.set(PDF);
    expect(parseResourceFile({ fileName: "a.pdf", bytes: big })).toEqual({
      ok: false,
      error: "fileTooLarge",
    });
    expect(parseResourceFile({ fileName: "a.pdf", bytes: bytes("<script>") })).toEqual({
      ok: false,
      error: "fileType",
    });
  });
});

describe("safeFileName", () => {
  it("retire le chemin, les guillemets et les caractères de contrôle", () => {
    expect(safeFileName('../../etc/"pass\r\nwd".pdf')).toBe("passwd.pdf");
    expect(safeFileName("  ")).toBe("document");
  });
});
