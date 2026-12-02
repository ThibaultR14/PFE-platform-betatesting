import { expect, test } from "@playwright/test";
import { t } from "@microbeta/i18n";

test("/app redirige vers la connexion sans session", async ({ page }) => {
  await page.goto("/app");

  await expect(page).toHaveURL(/\/connexion\?callbackUrl=%2Fapp$/);
  await expect(page.getByRole("heading", { level: 1, name: t("web.signIn.title") })).toBeVisible();
  await expect(page.getByRole("button", { name: t("web.signIn.button") })).toBeVisible();
});

test("une sous-page de /app garde son chemin de retour", async ({ page }) => {
  await page.goto("/app/campagnes/abc?onglet=reponses");

  const url = new URL(page.url());
  expect(url.pathname).toBe("/connexion");
  expect(url.searchParams.get("callbackUrl")).toBe("/app/campagnes/abc?onglet=reponses");
});

test("un faux cookie de session ne donne pas accès à /app", async ({ page, context, baseURL }) => {
  await context.addCookies([
    { name: "authjs.session-token", value: "pas-un-jwt-valide", url: baseURL ?? "" },
  ]);
  await page.goto("/app");

  await expect(page).toHaveURL(/\/connexion/);
});

test("la page de connexion affiche l'erreur renvoyée par Auth.js", async ({ page }) => {
  await page.goto("/connexion?error=AccessDenied");

  await expect(
    page.getByRole("alert").filter({ hasText: t("web.signIn.errors.AccessDenied") }),
  ).toBeVisible();
});

test("l'accueil mène à l'espace porteur", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: t("web.home.cta") }).click();

  await expect(page).toHaveURL(/\/connexion/);
});
