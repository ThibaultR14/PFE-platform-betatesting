import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

const action = (name: "launch" | "pause" | "resume" | "finish") =>
  t(`web.campaign.actions.${name}`);

test("impossible de lancer une campagne invalide : le message dit quoi corriger", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Sans question"]);
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await page.getByRole("button", { name: action("launch") }).click();
  const dialog = page.getByRole("dialog", { name: t("web.campaign.actions.confirm.launch.title") });
  await dialog
    .getByRole("button", { name: t("web.campaign.actions.confirm.launch.submit") })
    .click();

  await expect(
    page.getByRole("alert").filter({ hasText: t("web.campaign.actions.cannotLaunch") }),
  ).toBeVisible();
  await expect(page.getByTestId("launch-errors")).toHaveText(
    t("web.campaign.actions.launchErrors.emptyMicroTest", { title: "Sans question" }),
  );
  await expect(page.getByText(t("web.status.campaign.DRAFT"), { exact: true })).toBeVisible();
  expect((await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } })).status).toBe(
    "DRAFT",
  );
});

test("lancer, mettre en pause, reprendre, puis terminer", async ({ page, owner, prisma }) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await prisma.question.create({
    data: { microTestId: microTests[0]!.id, position: 0, type: "YESNO", prompt: "Facile ?" },
  });
  await page.goto(`/app/campaigns/${campaign.id}/corpus`);

  await page.getByRole("button", { name: action("launch") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("web.campaign.actions.confirm.launch.submit") })
    .click();
  await expect(page.getByText(t("web.campaign.actions.done.launch"))).toBeVisible();
  await expect(page.getByText(t("web.status.campaign.ACTIVE"), { exact: true })).toBeVisible();

  await page.getByRole("button", { name: action("pause") }).click();
  await expect(page.getByText(t("web.status.campaign.PAUSED"), { exact: true })).toBeVisible();

  await page.getByRole("button", { name: action("resume") }).click();
  await expect(page.getByText(t("web.status.campaign.ACTIVE"), { exact: true })).toBeVisible();

  await page.getByRole("button", { name: action("finish") }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: t("web.campaign.actions.confirm.finish.submit") })
    .click();
  await expect(page.getByText(t("web.status.campaign.DONE"), { exact: true })).toBeVisible();
  // Terminée : plus aucune action.
  await expect(page.getByRole("group", { name: t("web.campaign.actions.label") })).toHaveCount(0);
});

test("régler le rythme et les relances", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/settings`);

  const cadence = page.getByLabel(t("web.settings.fields.cadenceHours.label"));
  const reminder1 = page.getByLabel(t("web.settings.fields.reminder1Hours.label"));
  const reminder2 = page.getByLabel(t("web.settings.fields.reminder2Hours.label"));
  await expect(cadence).toHaveValue("48");
  await expect(reminder1).toHaveValue("24");
  await expect(reminder2).toHaveValue("72");

  // Relance 2 avant la relance 1 : refusé, avec le message sous le champ.
  await reminder2.fill("12");
  await page.getByRole("button", { name: t("web.settings.submit") }).click();
  await expect(page.getByText(t("web.settings.errors.notAfterReminder1"))).toBeVisible();

  await page.getByLabel(t("web.settings.fields.cadenceHours.label")).fill("24");
  await page.getByLabel(t("web.settings.fields.reminder2Hours.label")).fill("48");
  await page.getByRole("button", { name: t("web.settings.submit") }).click();
  await expect(page.getByText(t("web.settings.saved"))).toBeVisible();

  expect(await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } })).toMatchObject({
    cadenceHours: 24,
    reminder1Hours: 24,
    reminder2Hours: 48,
  });
  await page.reload();
  await expect(page.getByLabel(t("web.settings.fields.cadenceHours.label"))).toHaveValue("24");
});
