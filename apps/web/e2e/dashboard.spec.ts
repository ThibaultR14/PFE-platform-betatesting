import type { PrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

const HOUR = 3_600_000;
const hoursAgo = (h: number) => new Date(Date.now() - h * HOUR);

type TesterStatus = "INVITED" | "ACTIVE" | "PAUSED" | "INACTIVE" | "UNREACHABLE" | "OPTED_OUT";
type AssignmentStatus = "SCHEDULED" | "SENT" | "IN_PROGRESS" | "COMPLETED" | "SKIPPED";

async function addTester(
  prisma: PrismaClient,
  campaignId: string,
  name: string,
  status: TesterStatus,
  assignments: [microTestId: string, status: AssignmentStatus, sentHoursAgo: number | null][],
) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `e2e-${name}-${Date.now()}${Math.floor(Math.random() * 1000)}`,
      displayName: name,
      source: "INVITE_LINK",
      status,
    },
  });
  for (const [microTestId, aStatus, sent] of assignments) {
    await prisma.assignment.create({
      data: {
        testerId: tester.id,
        microTestId,
        status: aStatus,
        scheduledAt: sent === null ? new Date() : hoursAgo(sent),
        sentAt: sent === null ? null : hoursAgo(sent),
        completedAt: aStatus === "COMPLETED" ? new Date() : null,
      },
    });
  }
}

test("chaque statut testeur et chaque état d'envoi s'affichent, avec le taux de complétion", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Accueil", "Profil"]);
  const [mt1, mt2] = microTests.map((mt) => mt.id) as [string, string];
  await addTester(prisma, campaign.id, "Alice", "ACTIVE", [
    [mt1, "COMPLETED", 50],
    [mt2, "IN_PROGRESS", 1],
  ]);
  await addTester(prisma, campaign.id, "Bob", "ACTIVE", [[mt1, "SENT", 30]]);
  await addTester(prisma, campaign.id, "Chloé", "PAUSED", [[mt1, "SCHEDULED", null]]);
  await addTester(prisma, campaign.id, "David", "UNREACHABLE", [[mt1, "SKIPPED", 80]]);
  await addTester(prisma, campaign.id, "Ines", "INVITED", []);
  await addTester(prisma, campaign.id, "Jules", "INACTIVE", [[mt1, "SENT", 2]]);
  await addTester(prisma, campaign.id, "Emma", "OPTED_OUT", [
    [mt1, "COMPLETED", 60],
    [mt2, "COMPLETED", 40],
  ]);

  await page.goto(`/app/campaigns/${campaign.id}`);
  await expect(page).toHaveURL(/\/dashboard$/);

  const rows = page.getByTestId("progress-row");
  await expect(rows.getByTestId("progress-tester")).toHaveText([
    "Alice",
    "Bob",
    "Chloé",
    "David",
    "Ines",
    "Jules",
    "Emma",
  ]);
  const row = (name: string) => rows.filter({ hasText: name });
  const label = (status: TesterStatus) => t(`web.status.tester.${status}`);
  const sent = (status: AssignmentStatus) => t(`web.status.assignment.${status}`);

  await expect(row("Alice")).toContainText(label("ACTIVE"));
  await expect(row("Alice")).toContainText(sent("COMPLETED"));
  await expect(row("Alice")).toContainText(sent("IN_PROGRESS"));
  await expect(row("Alice")).toContainText("1 / 2");
  // Envoyé il y a 30 h, relance 1 à 24 h : en retard.
  await expect(row("Bob")).toContainText(t("web.status.late"));
  await expect(row("Chloé")).toContainText(label("PAUSED"));
  await expect(row("Chloé")).toContainText(sent("SCHEDULED"));
  await expect(row("David")).toContainText(label("UNREACHABLE"));
  await expect(row("David")).toContainText(sent("SKIPPED"));
  await expect(row("Ines")).toContainText(label("INVITED"));
  await expect(row("Ines")).toContainText(t("web.dashboard.matrix.notAssigned"));
  await expect(row("Jules")).toContainText(label("INACTIVE"));
  await expect(row("Jules")).toContainText(sent("SENT"));
  await expect(row("Emma")).toContainText(label("OPTED_OUT"));

  // Emma (désinscrite) exclue : 1 terminé sur 6 testeurs × 2 micro-tests = 8 %.
  await expect(page.getByTestId("completion-rate")).toHaveText(
    t("web.dashboard.completion.value", { percent: 8 }),
  );
  await expect(
    page.getByText(t("web.dashboard.completion.detail", { completed: 1, expected: 12 })),
  ).toBeVisible();
  await expect(page.getByText(t("web.dashboard.late.one"))).toBeVisible();
});

test("la page se met à jour toute seule toutes les 30 s", async ({ page, owner, prisma }) => {
  await page.clock.install();
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Accueil"]);
  await addTester(prisma, campaign.id, "Alice", "ACTIVE", [[microTests[0]!.id, "SENT", 1]]);
  await page.goto(`/app/campaigns/${campaign.id}/dashboard`);
  await expect(page.getByTestId("completion-rate")).toHaveText(
    t("web.dashboard.completion.value", { percent: 0 }),
  );

  // Le testeur termine son micro-test (par Discord) : rien à faire côté porteur.
  await prisma.assignment.updateMany({
    where: { microTestId: microTests[0]!.id },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  // Avance l'horloge de 30 s jusqu'à la mise à jour : sous charge, la page peut finir de
  // s'hydrater (et lancer son minuteur) après le premier saut.
  await expect(async () => {
    await page.clock.runFor(31_000);
    await expect(page.getByTestId("completion-rate")).toHaveText(
      t("web.dashboard.completion.value", { percent: 100 }),
      { timeout: 3_000 },
    );
  }).toPass({ timeout: 30_000 });
});

test("sans testeur, le tableau de bord renvoie au lien d'invitation", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Accueil"]);
  await page.goto(`/app/campaigns/${campaign.id}/dashboard`);
  await expect(page.getByText(t("web.dashboard.empty"))).toBeVisible();
  await expect(page.getByTestId("completion-rate")).toHaveText(t("web.dashboard.completion.none"));
});
