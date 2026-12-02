import { t } from "@microbeta/i18n";
import { expect, test } from "./support/fixtures";

test("un porteur connecté arrive sur sa liste de campagnes, vide", async ({ page, owner }) => {
  await page.goto("/app");

  await expect(page).toHaveURL(/\/app\/campaigns$/);
  await expect(page.getByText(owner.name)).toBeVisible();
  await expect(page.getByText(t("web.campaigns.empty"))).toBeVisible();
});

test("créer une campagne : elle apparaît en brouillon dans la liste", async ({
  page,
  owner,
  prisma,
}) => {
  await page.goto("/app/campaigns");
  await page.getByRole("link", { name: t("web.campaigns.new") }).click();
  await expect(page).toHaveURL(/\/app\/campaigns\/new$/);

  await page.getByLabel(t("web.campaignForm.fields.name.label")).fill("Appli de covoiturage");
  await page
    .getByLabel(t("web.campaignForm.fields.productDescription.label"))
    .fill("Une appli de covoiturage entre étudiants du même campus.");
  await page
    .getByLabel(t("web.campaignForm.fields.productUrl.label"))
    .fill("https://covoit.example");
  await page.getByLabel(t("web.campaignForm.fields.deadline.label")).fill("2099-06-30");
  await page.getByRole("button", { name: t("web.campaignForm.submit") }).click();

  await expect(page).toHaveURL(/\/app\/campaigns$/);
  const row = page.getByTestId("campaign-row");
  await expect(row).toHaveCount(1);
  await expect(row.getByRole("rowheader")).toHaveText("Appli de covoiturage");
  await expect(row.getByText(t("web.status.campaign.DRAFT"))).toBeVisible();
  await expect(row.getByText("30 juin 2099")).toBeVisible();

  const stored = await prisma.campaign.findFirstOrThrow({ where: { ownerId: owner.id } });
  expect(stored).toMatchObject({
    status: "DRAFT",
    productUrl: "https://covoit.example",
    deadline: new Date("2099-06-30T21:59:59Z"),
  });
  expect(stored.inviteCode).toMatch(/^[2-9A-Z]{4}-[2-9A-Z]{4}$/);
});

test("les erreurs de validation s'affichent sous chaque champ", async ({ page, owner }) => {
  expect(owner.id).toBeTruthy();
  await page.goto("/app/campaigns/new");

  await page.getByLabel(t("web.campaignForm.fields.productUrl.label")).fill("covoit.example");
  await page.getByLabel(t("web.campaignForm.fields.deadline.label")).fill("2020-01-01");
  await page.getByRole("button", { name: t("web.campaignForm.submit") }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: t("web.campaignForm.errorSummary") }),
  ).toBeVisible();

  const name = page.getByLabel(t("web.campaignForm.fields.name.label"));
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription(new RegExp(t("web.campaignForm.errors.required")));

  const description = page.getByLabel(t("web.campaignForm.fields.productDescription.label"));
  await expect(description).toHaveAttribute("aria-invalid", "true");

  const url = page.getByLabel(t("web.campaignForm.fields.productUrl.label"));
  await expect(url).toHaveValue("covoit.example");
  await expect(page.getByText(t("web.campaignForm.errors.invalidUrl"))).toBeVisible();
  await expect(page.getByText(t("web.campaignForm.errors.pastDate"))).toBeVisible();

  // Le message d'accueil, facultatif et vide, n'est pas en erreur.
  await expect(page.getByLabel(t("web.campaignForm.fields.welcomeMessage.label"))).toHaveAttribute(
    "aria-invalid",
    "false",
  );
});

test("se déconnecter ramène à l'accueil et ferme l'accès à /app", async ({ page, owner }) => {
  await page.goto("/app/campaigns");
  await expect(page.getByText(owner.name)).toBeVisible();

  await page.getByRole("button", { name: t("web.header.signOut") }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/app");
  await expect(page).toHaveURL(/\/connexion/);
});
