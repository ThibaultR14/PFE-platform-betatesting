import { describe, expect, it } from "vitest";
import { renderEmail } from "./layout";

describe("renderEmail", () => {
  it("donne la même chose en texte et en HTML, dans l'ordre, sans les blocs absents", () => {
    const { subject, text, html } = renderEmail({
      subject: "Sujet",
      blocks: [
        { type: "text", text: "Salut," },
        null,
        { type: "quote", text: "ligne 1\nligne 2" },
        { type: "button", label: "Répondre", url: "https://x.fr/t/abc" },
        { type: "links", title: "Options :", links: [{ label: "Pause", url: "https://x.fr/p" }] },
      ],
      footer: ["Pourquoi", "Confidentialité"],
    });

    expect(subject).toBe("Sujet");
    expect(text).toBe(
      [
        "Salut,",
        "> ligne 1\n> ligne 2",
        "Répondre :\nhttps://x.fr/t/abc",
        "Options :\n- Pause : https://x.fr/p",
        "Pourquoi\nConfidentialité",
      ].join("\n\n"),
    );
    expect(html).toContain("ligne 1<br>ligne 2");
    expect(html).toContain('href="https://x.fr/t/abc"');
    expect(html).toContain("Pourquoi<br>Confidentialité");
  });

  it("échappe le HTML écrit par le porteur ou le testeur", () => {
    const nasty = `<img src=x onerror="alert('1')"> & co`;
    const { html, text } = renderEmail({
      subject: "s",
      blocks: [
        { type: "text", text: nasty },
        { type: "quote", text: nasty },
        { type: "button", label: nasty, url: 'https://x.fr/"><script>' },
      ],
      footer: [nasty],
    });

    expect(html).not.toContain("<img");
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt; &amp; co");
    // Le texte brut n'est pas du HTML : il reste tel quel.
    expect(text).toContain(nasty);
  });

  it("garde le sujet sur une ligne, et le coupe", () => {
    const subjectOf = (subject: string) => renderEmail({ subject, blocks: [], footer: [] }).subject;
    expect(subjectOf("Covoit\r\nBcc: x@y.fr")).toBe("Covoit Bcc: x@y.fr");
    expect(subjectOf("a".repeat(300))).toHaveLength(150);
  });
});
