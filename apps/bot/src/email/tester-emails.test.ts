import { describe, expect, it } from "vitest";
import { emailLinks } from "./links";
import {
  buildConfirmationEmail,
  buildMicroTestEmail,
  buildReminderEmail,
  buildReplyEmail,
} from "./tester-emails";

const WEB_URL = "https://pipette.app";
const now = new Date("2026-12-15T12:00:00Z");
const links = await emailLinks(
  { webUrl: WEB_URL, testerLinkSecret: "s".repeat(32) },
  "tester-1",
  now,
);
const answerUrl = await links.microTest("assignment-1");
const base = { testerName: "Alice", campaignName: "Covoit", links };

/** Les options attendues sous chaque email d'après l'accord. */
function expectOptions({ text, html }: { text: string; html?: string }) {
  for (const intent of ["pause", "resume", "question", "stop"] as const) {
    expect(text).toContain(links.participation(intent));
    expect(html).toContain(links.participation(intent));
  }
}

describe("buildConfirmationEmail", () => {
  const input = {
    campaignName: "Covoit",
    ownerName: "Léa",
    welcomeMessage: "Merci de ton aide !",
    productUrl: "https://covoit.example",
    duration: { count: 3, minutesPerTest: 5, totalMinutes: 15 },
    links,
  };

  it("présente la campagne et mène à la page d'accord, sans les options", () => {
    const email = buildConfirmationEmail(input);
    expect(email.subject).toBe("Confirme ta participation à Covoit");
    expect(email.text).toContain("Covoit, un projet de Léa");
    expect(email.text).toContain("> Merci de ton aide !");
    expect(email.text).toContain("3 micro-tests d'environ 5 minutes");
    expect(email.text).toContain("https://covoit.example");
    expect(email.text).toContain(links.participation());
    expect(email.text).toContain(`${WEB_URL}/confidentialite`);
    expect(email.text).not.toContain("action=");
  });

  it("omet ce qui manque", () => {
    const { text } = buildConfirmationEmail({
      ...input,
      welcomeMessage: "  ",
      productUrl: null,
      duration: { count: 0, minutesPerTest: 0, totalMinutes: 0 },
    });
    expect(text).not.toContain(">");
    expect(text).not.toContain("minutes");
    expect(text).not.toContain("covoit.example");
  });
});

describe("buildMicroTestEmail", () => {
  const input = {
    ...base,
    title: " Publier un trajet ",
    step: { number: 2, total: 4 },
    instructions: "Publie un trajet.\nPuis annule-le.",
    estimatedMinutes: 5,
    questionCount: 4,
    documentCount: 2,
    answerUrl,
  };

  it("donne le rang, la durée, les consignes, les documents, le lien et les options", () => {
    const email = buildMicroTestEmail(input);
    expect(email.subject).toBe("Covoit, micro-test 2 sur 4 : Publier un trajet");
    expect(email.text).toContain("Salut Alice,");
    expect(email.text).toContain("Environ 5 minutes · 4 questions");
    expect(email.text).toContain("> Publie un trajet.\n> Puis annule-le.");
    expect(email.text).toContain("2 documents à consulter");
    expect(email.text).toContain(answerUrl);
    expectOptions(email);
  });

  it("sans rang (archivé), consignes ni document", () => {
    const { subject, text } = buildMicroTestEmail({
      ...input,
      step: null,
      instructions: null,
      documentCount: 0,
    });
    expect(subject).toBe("Covoit : Publier un trajet");
    expect(text).not.toContain("document");
    expect(text).not.toContain(">");
  });
});

describe("buildReminderEmail", () => {
  const input = {
    ...base,
    title: "Publier un trajet",
    step: { number: 2, total: 4 },
    answerUrl,
    hoursBeforeInactive: 48,
  };

  it("la seconde annonce l'arrêt des envois, pas la première", () => {
    const first = buildReminderEmail({ ...input, reminderNumber: 1 });
    expect(first.subject).toBe("Petit rappel : « Publier un trajet » attend tes réponses (Covoit)");
    expect(first.text).not.toContain("j'arrêterai les envois");
    expectOptions(first);

    const second = buildReminderEmail({ ...input, reminderNumber: 2 });
    expect(second.subject).toContain("Dernier rappel");
    expect(second.text).toContain("d'ici 2 jours, j'arrêterai les envois");
    expect(second.text).toContain(answerUrl);
    expectOptions(second);
  });
});

describe("buildReplyEmail", () => {
  it("rappelle la question et donne la réponse entière", () => {
    const reply = "Non.\n".repeat(400);
    const email = buildReplyEmail({ ...base, ownerName: "Léa", question: "Un permis ?", reply });
    expect(email.subject).toBe("Léa a répondu à ta question (Covoit)");
    expect(email.text).toContain("> Un permis ?");
    expect(email.text).toContain(reply);
    expectOptions(email);
  });
});

it("emailLinks refuse de préparer un email sans lien vers le site", async () => {
  await expect(emailLinks({ webUrl: null, testerLinkSecret: "s" }, "t", now)).rejects.toThrow(
    "PUBLIC_WEB_URL",
  );
});
