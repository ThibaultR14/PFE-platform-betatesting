import { questionSnapshot, signTesterLink } from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { devices } from "@playwright/test";
import { campaignWith } from "./support/data";
import { E2E_TESTER_LINK_SECRET } from "./support/env";
import { expect, test } from "./support/fixtures";

// Page pensée d'abord pour mobile.
test.use({ ...devices["Pixel 7"] });

/** Campagne lancée, micro-test de 5 questions (un de chaque type) envoyé à Bob, et son lien. */
async function sentMicroTest(prisma: PrismaClient, ownerId: string) {
  const { campaign, microTests } = await campaignWith(prisma, ownerId, ["Inscription", "Profil"]);
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "ACTIVE" } });
  const mt = microTests[0]!;
  await prisma.microTest.update({
    where: { id: mt.id },
    data: { instructions: "Créez un compte." },
  });
  const q = (
    position: number,
    type: "TEXT" | "RATING" | "SINGLE" | "MULTI" | "YESNO",
    prompt: string,
    extra = {},
  ) => prisma.question.create({ data: { microTestId: mt.id, position, type, prompt, ...extra } });
  const questions = [
    await q(0, "RATING", "L'inscription était-elle facile ?"),
    await q(1, "YESNO", "Avez-vous reçu l'email de confirmation ?"),
    await q(2, "SINGLE", "Sur quel appareil ?", { options: ["iPhone", "Android"] }),
    await q(3, "MULTI", "Qu'est-ce qui vous a gêné ?", {
      options: ["Trop de champs", "Textes peu clairs", "Rien"],
    }),
    await q(4, "TEXT", "Une remarque ?", { required: false }),
  ];
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: `e2e-t-${Date.now()}${Math.floor(Math.random() * 1e6)}`,
      displayName: "Bob",
      source: "INVITE_LINK",
      status: "ACTIVE",
      consentAt: new Date(),
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: mt.id,
      status: "SENT",
      scheduledAt: new Date(),
      sentAt: new Date(),
    },
  });
  const token = await signTesterLink(
    { testerId: tester.id, assignmentId: assignment.id },
    E2E_TESTER_LINK_SECRET,
  );
  return { campaign, microTests, questions, tester, assignment, token };
}

test("répondre à un micro-test complet depuis le lien du bot", async ({ page, owner, prisma }) => {
  const s = await sentMicroTest(prisma, owner.id);
  await page.context().clearCookies();
  await page.goto(`/t/${s.token}`);

  await expect(page.getByRole("heading", { name: "Inscription", level: 1 })).toBeVisible();
  await expect(page.getByText(t("web.testerPage.hello", { name: "Bob" }))).toBeVisible();
  await expect(page.getByText("Créez un compte.")).toBeVisible();
  await expect(page.getByTestId("web-question")).toHaveCount(5);
  await page.screenshot({ path: "test-results/tester-page-mobile.png", fullPage: true });

  // Oubli d'une question obligatoire : rien n'est enregistré, l'erreur est sous la question.
  await page.getByRole("button", { name: t("web.testerPage.submit") }).click();
  await expect(page.getByText(t("web.testerPage.errorSummary"))).toBeVisible();
  await expect(page.getByText(t("web.testerPage.errors.required"))).toHaveCount(4);
  expect(await prisma.answer.count({ where: { assignmentId: s.assignment.id } })).toBe(0);

  const question = (prompt: string) => page.getByTestId("web-question").filter({ hasText: prompt });
  await question("facile").getByText("4", { exact: true }).click();
  await question("email").getByText(t("web.testerPage.yes")).click();
  await question("appareil").getByText("Android").click();
  await question("gêné").getByText("Trop de champs").click();
  await question("gêné").getByText("Textes peu clairs").click();
  await question("remarque").getByRole("textbox").fill("Le bouton suivant était caché.");
  await page.getByRole("button", { name: t("web.testerPage.submit") }).click();

  await expect(
    page.getByRole("heading", { name: t("web.testerPage.completed.title") }),
  ).toBeVisible();
  const answers = await prisma.answer.findMany({
    where: { assignmentId: s.assignment.id },
    orderBy: { question: { position: "asc" } },
  });
  expect(answers.map((a) => [a.value, a.channel])).toEqual([
    [4, "WEB"],
    [true, "WEB"],
    ["Android", "WEB"],
    [["Trop de champs", "Textes peu clairs"], "WEB"],
    ["Le bouton suivant était caché.", "WEB"],
  ]);
  expect(
    (await prisma.assignment.findUniqueOrThrow({ where: { id: s.assignment.id } })).status,
  ).toBe("COMPLETED");
  // Comme dans le chat : le micro-test suivant est planifié.
  await expect
    .poll(() =>
      prisma.assignment.count({
        where: { testerId: s.tester.id, microTestId: s.microTests[1]!.id },
      }),
    )
    .toBe(1);

  // Lien rouvert : merci, plus de formulaire.
  await page.reload();
  await expect(
    page.getByRole("heading", { name: t("web.testerPage.completed.title") }),
  ).toBeVisible();
  await expect(page.getByTestId("web-question")).toHaveCount(0);
});

test("reprise : une question déjà répondue dans Discord est affichée et sautée", async ({
  page,
  owner,
  prisma,
}) => {
  const s = await sentMicroTest(prisma, owner.id);
  await prisma.answer.create({
    data: {
      assignmentId: s.assignment.id,
      questionId: s.questions[0]!.id,
      questionSnapshot: questionSnapshot(s.questions[0]!),
      value: 5,
      channel: "DISCORD",
    },
  });
  await page.goto(`/t/${s.token}`);
  const first = page.getByTestId("web-question").first();
  await expect(first.getByTestId("already-answered")).toHaveText(
    t("web.testerPage.alreadyAnswered", { value: "5" }),
  );
  await expect(first.getByRole("radio")).toHaveCount(0);
});

test("jeton modifié ou expiré : refusé", async ({ page, owner, prisma }) => {
  const s = await sentMicroTest(prisma, owner.id);
  await page.goto(`/t/${s.token.slice(0, -4)}AAAA`);
  await expect(page.getByTestId("tester-page-message")).toContainText(
    t("web.testerPage.invalid.title"),
  );

  const old = await signTesterLink(
    { testerId: s.tester.id, assignmentId: s.assignment.id },
    E2E_TESTER_LINK_SECRET,
    new Date(Date.now() - 8 * 24 * 3_600_000),
  );
  await page.goto(`/t/${old}`);
  await expect(page.getByTestId("tester-page-message")).toContainText(
    t("web.testerPage.invalid.title"),
  );
  await expect(page.getByTestId("web-question")).toHaveCount(0);
});
