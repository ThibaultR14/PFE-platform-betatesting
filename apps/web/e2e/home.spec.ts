import { t } from "@microbeta/i18n";
import { expect, test } from "./support/fixtures";

test("l'accueil présente le produit à un visiteur non connecté", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);

  await expect(page).toHaveTitle(t("app.name"));
  await expect(page.getByRole("heading", { level: 1, name: t("app.tagline") })).toBeVisible();
  await expect(page.getByRole("heading", { name: t("web.home.steps.title") })).toBeVisible();
  await expect(page.getByTestId("home-plan-FREE")).toBeVisible();
  await expect(page.getByTestId("home-plan-PRO")).toBeVisible();
  // Se connecter directement depuis l'accueil, dans l'en-tête comme dans la présentation.
  await expect(page.getByRole("button", { name: t("web.signIn.button") })).toBeVisible();
  await expect(
    page.getByRole("button", { name: t("web.home.nav.signIn"), exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: t("web.home.footer.privacy") })).toBeVisible();
});

test("connecté, l'accueil mène à l'espace porteur", async ({ page, owner }) => {
  await page.goto("/");

  await expect(page.getByRole("button", { name: t("web.signIn.button") })).toHaveCount(0);
  await page.getByRole("link", { name: t("web.home.cta") }).click();
  await expect(page).toHaveURL(/\/app\/campaigns$/);
  await expect(page.getByTestId("owner-name")).toHaveText(owner.name);
});
