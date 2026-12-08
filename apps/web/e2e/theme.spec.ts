import { t } from "@microbeta/i18n";
import { expect, test } from "@playwright/test";

test("sombre par défaut, le choix du mode clair tient après rechargement", async ({ page }) => {
  await page.goto("/");
  const html = page.locator("html");
  const toggle = page.getByRole("switch", { name: t("web.theme.dark") });

  await expect(html).toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  await toggle.click();
  await expect(html).not.toHaveClass(/\bdark\b/);
  await expect(toggle).toHaveAttribute("aria-checked", "false");

  // Le choix est relu avant l'affichage, sur toutes les pages.
  await page.reload();
  await expect(html).not.toHaveClass(/\bdark\b/);
  await page.goto("/connexion");
  await expect(html).not.toHaveClass(/\bdark\b/);

  await page.getByRole("switch", { name: t("web.theme.dark") }).click();
  await expect(html).toHaveClass(/\bdark\b/);
});
