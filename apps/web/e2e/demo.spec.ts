import { readFile } from "node:fs/promises";
import { signTesterLink } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { FAKE_CORPUS } from "@microbeta/ai";
import { E2E_TESTER_LINK_SECRET } from "./support/env";
import { expect, test } from "./support/fixtures";

/*
 * Répétition automatique de la démo jury (docs/demo.md, #34) : la partie site du déroulé, d'un
 * bout à l'autre, avec l'IA simulée. Discord est remplacé par la page web testeur : ce que le bot
 * ferait (créer le testeur à son accord, envoyer le premier micro-test) est fait en base.
 */
test("démo jury : de la campagne vide à l'export des réponses", async ({
  page,
  owner,
  prisma,
  browser,
}) => {
  test.slow();
  const [first] = FAKE_CORPUS.microTests;

  // 1. Créer la campagne.
  await page.goto("/app/campaigns/new");
  await page.getByLabel(t("web.campaignForm.fields.name.label")).fill("Flashy, révisions");
  await page
    .getByLabel(t("web.campaignForm.fields.productDescription.label"))
    .fill("Une appli de fiches de révision pour les étudiants, avec répétition espacée.");
  await page
    .getByLabel(t("web.campaignForm.fields.productUrl.label"))
    .fill("https://flashy.example");
  await page.getByRole("button", { name: t("web.campaignForm.submit") }).click();
  await expect(page).toHaveURL(/\/app\/campaigns$/);
  const campaign = await prisma.campaign.findFirstOrThrow({ where: { ownerId: owner.id } });

  // 2. Générer le corpus avec l'IA, puis le relire.
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("button", { name: t("web.generation.open"), exact: true }).click();
  const generate = page.getByRole("dialog", { name: t("web.generation.title") });
  await generate.getByRole("button", { name: t("web.generation.submit") }).click();
  await expect(generate).toBeHidden();
  await expect(page.getByTestId("microtest-title")).toHaveText(
    FAKE_CORPUS.microTests.map((mt) => mt.title),
  );

  // 3. Donner un document au testeur avec le premier micro-test.
  await page.getByRole("link", { name: first!.title }).click();
  const documents = page.getByTestId("microtest-resources");
  await documents.getByRole("button", { name: t("web.resources.addLink") }).click();
  const linkDialog = page.getByRole("dialog");
  await linkDialog
    .getByLabel(t("web.resources.form.url.label"))
    .fill("https://flashy.example/maquette");
  await linkDialog.getByLabel(t("web.resources.form.label.label")).fill("Maquette de l'accueil");
  await linkDialog.getByRole("button", { name: t("web.resources.form.submit") }).click();
  await expect(documents.getByTestId("resource-label")).toHaveText(["Maquette de l'accueil"]);

  // 4. Lancer la campagne et récupérer le lien d'invitation.
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);
  await page.getByRole("button", { name: t("web.campaign.actions.launch") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("web.campaign.actions.confirm.launch.submit") })
    .click();
  await expect(page.getByText(t("web.status.campaign.ACTIVE"), { exact: true })).toBeVisible();
  await page.goto(`/app/campaigns/${campaign.id}/settings`);
  await expect(page.getByLabel(t("web.settings.invite.label"), { exact: true })).toHaveValue(
    new RegExp(`/join/${campaign.inviteCode}$`),
  );

  // 5. Le testeur accepte, reçoit le premier micro-test (le bot) et répond sur la page web.
  const firstMicroTest = await prisma.microTest.findFirstOrThrow({
    where: { campaignId: campaign.id, title: first!.title, archivedAt: null },
  });
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: `e2e-demo-${Date.now()}${Math.floor(Math.random() * 1e6)}`,
      displayName: "Inès",
      source: "INVITE_LINK",
      status: "ACTIVE",
      consentAt: new Date(),
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: firstMicroTest.id,
      status: "SENT",
      scheduledAt: new Date(),
      sentAt: new Date(),
    },
  });
  const token = await signTesterLink(
    { testerId: tester.id, assignmentId: assignment.id },
    E2E_TESTER_LINK_SECRET,
  );
  const testerContext = await browser.newContext();
  const testerPage = await testerContext.newPage();
  await testerPage.goto(`/t/${token}`);
  await expect(testerPage.getByRole("heading", { name: first!.title, level: 1 })).toBeVisible();
  await expect(
    testerPage.getByTestId("tester-documents").getByRole("link", { name: /Maquette/ }),
  ).toHaveAttribute("href", "https://flashy.example/maquette");
  const question = (prompt: string) =>
    testerPage.getByTestId("web-question").filter({ hasText: prompt });
  await question("compris").getByText("4", { exact: true }).click();
  await question("plus loin").getByText(t("web.testerPage.yes")).click();
  await question("surpris").getByRole("textbox").fill("Les fiches se créent très vite.");
  await testerPage.getByRole("button", { name: t("web.testerPage.submit") }).click();
  await expect(
    testerPage.getByRole("heading", { name: t("web.testerPage.completed.title") }),
  ).toBeVisible();
  await testerContext.close();

  // 6. Le porteur voit la progression et les réponses.
  await page.goto(`/app/campaigns/${campaign.id}/dashboard`);
  await expect(page.getByText("Inès")).toBeVisible();
  await expect(page.getByTestId("completion-rate")).not.toHaveText(
    t("web.dashboard.completion.none"),
  );

  await page.goto(`/app/campaigns/${campaign.id}/results`);
  const card = (prompt: string) => page.getByTestId("question-result").filter({ hasText: prompt });
  await expect(card("compris").getByTestId("rating-mean")).toHaveText(
    t("web.results.rating.meanValue", { mean: "4" }),
  );
  await expect(card("surpris").getByTestId("text-answer")).toHaveText([
    "Les fiches se créent très vite.",
  ]);

  // 7. Export CSV.
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: t("web.results.export.button") }).click();
  const content = await readFile((await (await download).path())!, "utf8");
  expect(content).toContain("Inès;Première impression;");
  expect(content).toContain("Les fiches se créent très vite.");
});
