import { participationPath, signParticipationLink } from "@microbeta/core";
import type { PrismaClient, TesterStatus } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { devices } from "@playwright/test";
import { campaignWith } from "./support/data";
import { E2E_TESTER_LINK_SECRET } from "./support/env";
import { expect, test } from "./support/fixtures";

// Testeur par email, sans Discord (#107). Les pages s'ouvrent depuis un mail : mobile d'abord. Le bot
// ne tourne pas ici : le test signe lui-même le lien que le mail porterait.
test.use({ ...devices["Pixel 7"] });

/** Campagne lancée, de deux micro-tests d'une question oui / non. */
async function activeCampaign(prisma: PrismaClient, ownerId: string) {
  const { campaign, microTests } = await campaignWith(prisma, ownerId, ["Inscription", "Profil"]);
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status: "ACTIVE" } });
  for (const mt of microTests) {
    await prisma.question.create({
      data: { microTestId: mt.id, position: 0, type: "YESNO", prompt: `${mt.title} : clair ?` },
    });
  }
  return { campaign, microTests };
}

async function emailTester(prisma: PrismaClient, campaignId: string, status: TesterStatus) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      channel: "EMAIL",
      email: `e2e-${Date.now()}${Math.floor(Math.random() * 1e6)}@example.fr`,
      displayName: "Alice",
      source: "INVITE_LINK",
      status,
      consentAt: status === "INVITED" ? null : new Date(),
    },
  });
  return { tester, token: await signParticipationLink(tester.id, E2E_TESTER_LINK_SECRET) };
}

const statusOf = async (prisma: PrismaClient, id: string) =>
  (await prisma.tester.findUniqueOrThrow({ where: { id } })).status;

test("inscription par email, accord, deux micro-tests à la suite", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await activeCampaign(prisma, owner.id);
  await page.context().clearCookies();
  await page.goto(`/join/${campaign.inviteCode}`);

  // Les deux choix sont proposés.
  await expect(page.getByRole("link", { name: t("web.join.connect") })).toBeVisible();
  const name = page.getByLabel(t("web.join.channels.email.name"));
  const email = page.getByLabel(t("web.join.channels.email.email"));
  const submit = page.getByRole("button", { name: t("web.join.channels.email.submit") });
  await page.screenshot({ path: "test-results/join-channels-mobile.png", fullPage: true });

  // Adresse invalide : l'erreur est sous le champ, le nom tapé est gardé.
  await name.fill("Alice");
  await email.fill("alice@exemple");
  await submit.click();
  await expect(page.getByText(t("web.join.channels.email.errors.email.invalid"))).toBeVisible();
  await expect(name).toHaveValue("Alice");
  expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(0);

  await email.fill("alice@exemple.fr");
  await submit.click();
  await expect(page.getByTestId("join-outcome")).toHaveText(t("web.join.outcome.emailSent"));
  expect(page.url()).not.toContain("alice");
  const tester = await prisma.tester.findFirstOrThrow({ where: { campaignId: campaign.id } });
  expect(tester).toMatchObject({ channel: "EMAIL", status: "INVITED", email: "alice@exemple.fr" });
  const jobs = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) FROM pgboss.job WHERE name = 'send-welcome' AND data->>'testerId' = ${tester.id}`;
  expect(Number(jobs[0]?.count)).toBe(1);

  // Le lien du mail de confirmation : l'ouvrir ne vaut pas accord.
  await page.goto(
    participationPath(await signParticipationLink(tester.id, E2E_TESTER_LINK_SECRET)),
  );
  await expect(
    page.getByRole("heading", {
      name: t("web.participation.heading", { campaign: campaign.name }),
    }),
  ).toBeVisible();
  await page.screenshot({ path: "test-results/participation-consent-mobile.png", fullPage: true });
  expect(await statusOf(prisma, tester.id)).toBe("INVITED");
  await page.getByRole("button", { name: t("web.participation.consent.accept") }).click();
  await expect(page.getByTestId("participation-outcome")).toHaveText(
    t("web.participation.outcome.accepted"),
  );
  expect(await statusOf(prisma, tester.id)).toBe("ACTIVE");
  await page.screenshot({ path: "test-results/participation-mobile.png", fullPage: true });

  // Premier micro-test, puis le suivant sans attendre le délai.
  await page.getByRole("button", { name: t("web.participation.progress.startNext") }).click();
  await expect(page.getByRole("heading", { name: "Inscription", level: 1 })).toBeVisible();
  await page.getByText(t("web.testerPage.yes"), { exact: true }).click();
  await page.getByRole("button", { name: t("web.testerPage.submit") }).click();
  await expect(page.getByTestId("tester-page-message")).toContainText("par email");
  await page.screenshot({ path: "test-results/tester-done-mobile.png", fullPage: true });
  await page.getByRole("button", { name: t("web.testerPage.completed.startNext") }).click();
  await expect(page.getByRole("heading", { name: "Profil", level: 1 })).toBeVisible();
  await page.getByText(t("web.testerPage.no"), { exact: true }).click();
  await page.getByRole("button", { name: t("web.testerPage.submit") }).click();
  await expect(page.getByTestId("tester-page-message")).toContainText(
    t("web.testerPage.completed.last"),
  );

  await page.getByRole("link", { name: t("web.testerPage.participation") }).click();
  await expect(page.getByTestId("participation-progress")).toHaveText(
    t("web.participation.progress.done", { completed: 2, total: 2 }),
  );
  expect(
    await prisma.answer.count({ where: { assignment: { testerId: tester.id }, channel: "WEB" } }),
  ).toBe(2);
});

test("les liens du mail ne font rien seuls : pause, reprise et arrêt passent par un bouton", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await activeCampaign(prisma, owner.id);
  const { tester, token } = await emailTester(prisma, campaign.id, "ACTIVE");
  const request = page.getByTestId("participation-request");

  for (const intent of ["pause", "stop", "question", "resume"] as const) {
    await page.goto(participationPath(token, intent));
    await expect(request).toBeVisible();
    expect(await statusOf(prisma, tester.id)).toBe("ACTIVE");
  }

  await page.goto(participationPath(token, "pause"));
  await request.getByRole("button", { name: t("web.participation.confirm.pause.submit") }).click();
  await expect(page.getByTestId("participation-outcome")).toHaveText(
    t("web.participation.outcome.paused"),
  );
  expect(await statusOf(prisma, tester.id)).toBe("PAUSED");
  await page.screenshot({ path: "test-results/participation-paused-mobile.png", fullPage: true });

  await page.getByRole("button", { name: t("web.participation.options.resume") }).click();
  await expect(page.getByTestId("participation-outcome")).toHaveText(
    t("web.participation.outcome.resumed"),
  );
  expect(await statusOf(prisma, tester.id)).toBe("ACTIVE");

  // « Quitter » demande confirmation, et « Annuler » ne fait rien.
  await page.getByRole("link", { name: t("web.participation.options.stop") }).click();
  await request.getByRole("link", { name: t("web.participation.confirm.cancel") }).click();
  await expect(request).toHaveCount(0);
  expect(await statusOf(prisma, tester.id)).toBe("ACTIVE");
  await page.getByRole("link", { name: t("web.participation.options.stop") }).click();
  await request.getByRole("button", { name: t("web.participation.confirm.stop.submit") }).click();
  await expect(page.getByTestId("participation-message")).toContainText(
    t("web.participation.stopped.title"),
  );
  expect(await statusOf(prisma, tester.id)).toBe("OPTED_OUT");
});

test("question au porteur : vide, erreur ; envoyée, elle arrive dans sa boîte de réception", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await activeCampaign(prisma, owner.id);
  const { tester, token } = await emailTester(prisma, campaign.id, "ACTIVE");
  await page.goto(participationPath(token, "question"));

  const submit = page.getByRole("button", { name: t("web.participation.question.submit") });
  await submit.click();
  await expect(page.getByText(t("web.participation.question.errors.required"))).toBeVisible();
  await page.getByLabel(t("web.participation.question.label")).fill("Ça marche sur iPad ?");
  await submit.click();
  await expect(page.getByTestId("participation-outcome")).toHaveText(
    t("web.participation.outcome.asked"),
  );
  expect(await prisma.testerQuestion.count({ where: { testerId: tester.id } })).toBe(1);

  await page.goto("/app/inbox");
  await expect(page.getByTestId("inbox-question")).toContainText("Ça marche sur iPad ?");
});

test("lien modifié : message, sans rien révéler", async ({ page, owner, prisma }) => {
  const { campaign } = await activeCampaign(prisma, owner.id);
  const { token } = await emailTester(prisma, campaign.id, "ACTIVE");
  await page.goto(participationPath(`${token.slice(0, -4)}AAAA`));
  await expect(page.getByTestId("participation-message")).toContainText(
    t("web.participation.invalid.title"),
  );
  await expect(page.getByText(campaign.name)).toHaveCount(0);
});

test("page pas encore interactive (sans JavaScript) : tout le parcours marche quand même", async ({
  browser,
  baseURL,
  owner,
  prisma,
}) => {
  // Réseau lent : le testeur clique avant que les scripts soient chargés, le navigateur envoie alors
  // le formulaire lui-même.
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false });
  const page = await context.newPage();
  const { campaign } = await activeCampaign(prisma, owner.id);

  await page.goto(`/join/${campaign.inviteCode}`);
  const submit = page.getByRole("button", { name: t("web.join.channels.email.submit") });
  await submit.click();
  await expect(page.getByText(t("web.join.channels.email.errors.name.required"))).toBeVisible();
  await page.getByLabel(t("web.join.channels.email.name")).fill("Alice");
  await page.getByLabel(t("web.join.channels.email.email")).fill("alice@exemple.fr");
  await submit.click();
  await expect(page.getByTestId("join-outcome")).toHaveText(t("web.join.outcome.emailSent"));

  const tester = await prisma.tester.findFirstOrThrow({ where: { campaignId: campaign.id } });
  const token = await signParticipationLink(tester.id, E2E_TESTER_LINK_SECRET);
  await page.goto(participationPath(token));
  await page.getByRole("button", { name: t("web.participation.consent.accept") }).click();
  await page.getByRole("button", { name: t("web.participation.progress.startNext") }).click();

  // Réponse oubliée : erreur affichée. Puis la réponse, et le micro-test suivant.
  const send = page.getByRole("button", { name: t("web.testerPage.submit") });
  await send.click();
  await expect(page.getByText(t("web.testerPage.errorSummary"))).toBeVisible();
  await page.getByText(t("web.testerPage.yes"), { exact: true }).click();
  await send.click();
  await expect(page.getByTestId("tester-page-message")).toContainText("par email");
  await page.getByRole("button", { name: t("web.testerPage.completed.startNext") }).click();
  await expect(page.getByRole("heading", { name: "Profil", level: 1 })).toBeVisible();

  await page.goto(participationPath(token, "question"));
  await page.getByRole("button", { name: t("web.participation.question.submit") }).click();
  await expect(page.getByText(t("web.participation.question.errors.required"))).toBeVisible();
  await page.goto(participationPath(token, "stop"));
  await page.getByRole("button", { name: t("web.participation.confirm.stop.submit") }).click();
  await expect(page.getByTestId("participation-message")).toBeVisible();
  expect(await statusOf(prisma, tester.id)).toBe("OPTED_OUT");
  await context.close();
});
