import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { E2E_DISCORD_APPLICATION_ID } from "./support/env";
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
  // Sans email : inscription comme avant #96.
  expect(tester).toMatchObject({
    status: "INVITED",
    consentAt: null,
    source: "INVITE_LINK",
    email: null,
  });
  const jobs = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) FROM pgboss.job WHERE name = 'send-welcome' AND data->>'testerId' = ${tester.id}`;
  expect(Number(jobs[0]?.count)).toBe(1);

  // La session ne sert qu'une fois : revenir sur la page redemande la connexion.
  await page.goto(`/join/${campaign.inviteCode}`);
  await expect(page.getByRole("link", { name: t("web.join.connect") })).toBeVisible();
});

test("email facultatif : invalide, erreur et rien de créé ; corrigé, enregistré sans se reconnecter", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "ACTIVE" } });
  await page.context().clearCookies();
  await page.goto(`/join/${campaign.inviteCode}`);
  await page.getByRole("link", { name: t("web.join.connect") }).click();

  const email = page.getByLabel(t("web.join.consent.email.label"));
  await expect(email).toHaveAccessibleDescription(t("web.join.consent.email.hint"));
  await email.fill("alice@exemple");
  await page.getByRole("button", { name: t("web.join.consent.accept") }).click();

  // Pas getByRole("alert") : l'annonceur de routes de Next.js en est un aussi.
  await expect(page.getByText(t("web.join.consent.email.errors.invalid"))).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveValue("alice@exemple");
  expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(0);

  await email.fill(" alice@exemple.fr ");
  await page.getByRole("button", { name: t("web.join.consent.accept") }).click();

  await expect(page.getByTestId("join-outcome")).toHaveText(t("web.join.outcome.joined"));
  const tester = await prisma.tester.findFirstOrThrow({ where: { campaignId: campaign.id } });
  expect(tester).toMatchObject({ email: "alice@exemple.fr", status: "INVITED" });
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

test("le porteur trouve comment recruter sur son serveur Discord, puis le salon de l'annonce", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "ACTIVE" } });
  await page.goto(`/app/campaigns/${campaign.id}/settings`);

  const section = page.getByRole("region", { name: t("web.settings.guild.title") });
  const add = section.getByRole("link", {
    name: t("web.settings.guild.add", { appName: t("app.name") }),
  });
  const href = new URL((await add.getAttribute("href")) ?? "");
  expect(href.origin + href.pathname).toBe("https://discord.com/oauth2/authorize");
  expect(href.searchParams.get("client_id")).toBe(E2E_DISCORD_APPLICATION_ID);
  expect(href.searchParams.get("scope")).toBe("bot applications.commands");
  await expect(section.getByText("/annonce-campagne")).toBeVisible();
  await expect(section.getByText(t("web.settings.guild.none"))).toBeVisible();

  // `/annonce-campagne` enregistre le serveur et le salon (bot, #29).
  await prisma.campaign.update({
    where: { id: campaign.id },
    data: { discordGuildId: "400000000000000001", announceChannelId: "500000000000000001" },
  });
  await page.reload();
  await expect(section.getByText(t("web.settings.guild.published"))).toBeVisible();
  await expect(section.getByRole("link", { name: t("web.settings.guild.open") })).toHaveAttribute(
    "href",
    "https://discord.com/channels/400000000000000001/500000000000000001",
  );
});

test("la page de confidentialité s'affiche", async ({ page }) => {
  await page.goto("/confidentialite");
  await expect(page.getByRole("heading", { name: t("web.privacy.title"), level: 1 })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: t("web.privacy.sections.consent.title") }),
  ).toBeVisible();
  // À quoi sert l'email (#96).
  await expect(
    page.getByText(t("web.privacy.sections.why.body", { app: t("app.name") })),
  ).toBeVisible();
});
