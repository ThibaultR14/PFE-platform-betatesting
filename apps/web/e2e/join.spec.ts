import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

// Discord est simulé (DISCORD_API=fake) : « Continuer avec Discord » revient directement sur le
// site avec un compte inventé.

test("un testeur rejoint la campagne : créé en INVITED, accueil envoyé par le bot", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "ACTIVE" } });
  await page.context().clearCookies();
  await page.goto(`/join/${campaign.inviteCode}`);

  await expect(
    page.getByRole("heading", { name: t("web.join.title", { campaign: campaign.name }) }),
  ).toBeVisible();
  await page.getByRole("link", { name: t("web.join.connect") }).click();

  await expect(page.getByText(t("web.join.connectedAs", { name: "Testeur simulé" }))).toBeVisible();
  await expect(page.getByRole("link", { name: t("web.join.consent.privacy") })).toHaveAttribute(
    "href",
    "/confidentialite",
  );
  await page.getByRole("button", { name: t("web.join.consent.accept") }).click();

  await expect(page.getByTestId("join-outcome")).toHaveText(t("web.join.outcome.joined"));
  const tester = await prisma.tester.findFirstOrThrow({ where: { campaignId: campaign.id } });
  expect(tester).toMatchObject({ status: "INVITED", consentAt: null, source: "INVITE_LINK" });
  const jobs = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) FROM pgboss.job WHERE name = 'send-welcome' AND data->>'testerId' = ${tester.id}`;
  expect(Number(jobs[0]?.count)).toBe(1);

  // La session ne sert qu'une fois : revenir sur la page redemande la connexion.
  await page.goto(`/join/${campaign.inviteCode}`);
  await expect(page.getByRole("link", { name: t("web.join.connect") })).toBeVisible();
});

test("refuser l'accord ne crée rien", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "ACTIVE" } });
  await page.goto(`/join/${campaign.inviteCode}`);
  await page.getByRole("link", { name: t("web.join.connect") }).click();
  await page.getByRole("button", { name: t("web.join.consent.refuse") }).click();

  await expect(page.getByTestId("join-outcome")).toHaveText(t("web.join.outcome.refused"));
  expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(0);
});

for (const status of ["PAUSED", "DONE", "DRAFT"] as const) {
  test(`campagne ${status} : message adapté, pas d'inscription`, async ({
    page,
    owner,
    prisma,
  }) => {
    const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
    await prisma.campaign.update({ where: { id: campaign.id }, data: { status } });
    await page.goto(`/join/${campaign.inviteCode}`);

    await expect(page.getByTestId("join-closed")).toHaveText(t(`web.join.closed.${status}`));
    await expect(page.getByRole("link", { name: t("web.join.connect") })).toHaveCount(0);
  });
}

test("le porteur trouve le lien d'invitation dans les réglages", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await page.goto(`/app/campaigns/${campaign.id}/settings`);
  await expect(page.getByLabel(t("web.settings.invite.label"), { exact: true })).toHaveValue(
    new RegExp(`/join/${campaign.inviteCode}$`),
  );
});

test("la page de confidentialité s'affiche", async ({ page }) => {
  await page.goto("/confidentialite");
  await expect(page.getByRole("heading", { name: t("web.privacy.title"), level: 1 })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: t("web.privacy.sections.consent.title") }),
  ).toBeVisible();
});
