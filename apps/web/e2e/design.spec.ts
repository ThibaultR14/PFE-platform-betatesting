import { expect, test } from "@playwright/test";
import { fr, t } from "@microbeta/i18n";

test("/design affiche chaque section", async ({ page }) => {
  await page.goto("/design");

  await expect(page.getByRole("heading", { level: 1, name: t("web.design.title") })).toBeVisible();
  for (const title of Object.values(fr.web.design.sections)) {
    await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  }
});

test("/design montre les 6 statuts testeur et les 5 statuts d'envoi", async ({ page }) => {
  await page.goto("/design");

  const testers = page.getByTestId("tester-statuses");
  for (const label of Object.values(fr.web.status.tester)) {
    await expect(testers.getByText(label, { exact: true })).toBeVisible();
  }
  const assignments = page.getByTestId("assignment-statuses");
  for (const label of Object.values(fr.web.status.assignment)) {
    await expect(assignments.getByText(label, { exact: true })).toBeVisible();
  }
});

test("la fenêtre de dialogue s'ouvre et se ferme", async ({ page }) => {
  await page.goto("/design");
  await page.getByRole("button", { name: t("web.design.sample.dialogOpen") }).click();

  const dialog = page.getByRole("dialog", { name: t("web.design.sample.dialogTitle") });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: t("web.ui.close") }).click();
  await expect(dialog).toBeHidden();
});

test("une notification s'affiche", async ({ page }) => {
  await page.goto("/design");
  await page.getByRole("button", { name: t("web.design.sample.toastSuccess") }).click();

  await expect(page.getByText(t("web.design.sample.toastSuccessMessage"))).toBeVisible();
});
