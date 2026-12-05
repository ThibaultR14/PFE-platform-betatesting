import type { PrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

async function askQuestion(prisma: PrismaClient, campaignId: string, tester: string, body: string) {
  const row = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `e2e-q-${Date.now()}${Math.floor(Math.random() * 1e6)}`,
      displayName: tester,
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  return prisma.testerQuestion.create({ data: { testerId: row.id, body } });
}

test("répondre à une question : en-tête mis à jour, tâche reply envoyée, réponse visible", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  const q = await askQuestion(
    prisma,
    campaign.id,
    "Bob",
    "Faut-il un vrai permis pour publier un trajet ?",
  );
  await askQuestion(prisma, campaign.id, "Alice", "Où trouver l'appli ?");

  await page.goto("/app/campaigns");
  await expect(page.getByTestId("inbox-count")).toContainText("2");
  await page.getByRole("link", { name: new RegExp(t("web.header.inbox")) }).click();
  await expect(page).toHaveURL(/\/app\/inbox$/);

  const card = page.getByTestId("inbox-question").filter({ hasText: "vrai permis" });
  await card
    .getByLabel(t("web.inbox.reply.label", { tester: "Bob" }))
    .fill("Oui, le permis B suffit.");
  await card.getByRole("button", { name: t("web.inbox.reply.submit") }).click();

  await expect(page.getByText(t("web.inbox.reply.sent", { tester: "Bob" }))).toBeVisible();
  await expect(page.getByTestId("inbox-count")).toContainText("1");
  // Répondue : elle quitte la liste « en attente ».
  await expect(page.getByTestId("inbox-body")).toHaveText(["Où trouver l'appli ?"]);

  expect(await prisma.testerQuestion.findUniqueOrThrow({ where: { id: q.id } })).toMatchObject({
    status: "ANSWERED",
    reply: "Oui, le permis B suffit.",
  });
  const jobs = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) FROM pgboss.job WHERE name = 'reply' AND data->>'testerQuestionId' = ${q.id}`;
  expect(Number(jobs[0]?.count)).toBe(1);

  // Filtre « Répondues » : la réponse est affichée.
  await page.getByLabel(t("web.inbox.filters.state")).selectOption("answered");
  await page.getByRole("button", { name: t("web.inbox.filters.apply") }).click();
  await expect(page.getByTestId("inbox-reply")).toHaveText(["Oui, le permis B suffit."]);
});

test("une réponse vide est refusée, sous le champ", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, []);
  await askQuestion(prisma, campaign.id, "Bob", "Question ?");
  await page.goto("/app/inbox");
  await page.getByRole("button", { name: t("web.inbox.reply.submit") }).click();
  await expect(page.getByText(t("web.inbox.reply.errors.required"))).toBeVisible();
});

test("filtre par campagne, et rien des campagnes des autres porteurs", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign: a } = await campaignWith(prisma, owner.id, []);
  const { campaign: b } = await campaignWith(prisma, owner.id, []);
  await prisma.campaign.update({ where: { id: b.id }, data: { name: "Agenda partagé" } });
  await askQuestion(prisma, a.id, "Bob", "Question covoit");
  await askQuestion(prisma, b.id, "Chloé", "Question agenda");
  const stranger = await prisma.user.create({
    data: { discordId: `e2e-s-${Date.now()}`, name: "Autre" },
  });
  try {
    const { campaign: s } = await campaignWith(prisma, stranger.id, []);
    await askQuestion(prisma, s.id, "Eve", "Question d'un autre porteur");

    await page.goto("/app/inbox");
    await expect(page.getByTestId("inbox-body")).toHaveText(["Question covoit", "Question agenda"]);

    await page
      .getByLabel(t("web.inbox.filters.campaign"))
      .selectOption({ label: "Agenda partagé" });
    await page.getByRole("button", { name: t("web.inbox.filters.apply") }).click();
    await expect(page.getByTestId("inbox-body")).toHaveText(["Question agenda"]);

    // Un id de campagne d'un autre porteur dans l'URL est ignoré.
    await page.goto(`/app/inbox?campagne=${s.id}`);
    await expect(page.getByText("Question d'un autre porteur")).toHaveCount(0);
  } finally {
    await prisma.user.delete({ where: { id: stranger.id } });
  }
});
