import { questionSnapshot } from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

type Kind = "TEXT" | "RATING" | "SINGLE" | "MULTI" | "YESNO";

/** Une réponse par valeur, chacune d'un testeur différent, avec la copie de la question. */
async function answerAll(
  prisma: PrismaClient,
  campaignId: string,
  microTestId: string,
  questionId: string,
  values: unknown[],
) {
  const question = await prisma.question.findUniqueOrThrow({ where: { id: questionId } });
  for (const [i, value] of values.entries()) {
    const tester = await prisma.tester.create({
      data: {
        campaignId,
        discordUserId: `e2e-r-${Date.now()}${Math.floor(Math.random() * 1e6)}`,
        displayName: `T${i}`,
        source: "INVITE_LINK",
        status: "ACTIVE",
      },
    });
    const assignment = await prisma.assignment.create({
      data: {
        testerId: tester.id,
        microTestId,
        status: "COMPLETED",
        scheduledAt: new Date(),
        sentAt: new Date(),
        completedAt: new Date(),
      },
    });
    await prisma.answer.create({
      data: {
        assignmentId: assignment.id,
        questionId,
        questionSnapshot: questionSnapshot(question),
        value: value as never,
        channel: "DISCORD",
        createdAt: new Date(Date.now() + i * 1000),
      },
    });
  }
}

async function question(
  prisma: PrismaClient,
  microTestId: string,
  position: number,
  type: Kind,
  prompt: string,
  options?: string[],
) {
  return prisma.question.create({
    data: { microTestId, position, type, prompt, ...(options ? { options } : {}) },
  });
}

test("chaque type de question a ses résultats, les versions sont séparées", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Inscription"]);
  const mt = microTests[0]!.id;
  const answer = (qId: string, values: unknown[]) =>
    answerAll(prisma, campaign.id, mt, qId, values);

  const rating = await question(prisma, mt, 0, "RATING", "L'inscription était-elle facile ?");
  await answer(rating.id, [5, 4, 4, 1, null]);
  const single = await question(prisma, mt, 1, "SINGLE", "Votre téléphone ?", [
    "iPhone",
    "Android",
  ]);
  await answer(single.id, ["iPhone", "Android", "Android"]);
  const multi = await question(prisma, mt, 2, "MULTI", "Qu'est-ce qui vous a gêné ?", [
    "Trop de champs",
    "Textes peu clairs",
    "Rien",
  ]);
  await answer(multi.id, [["Trop de champs", "Textes peu clairs"], ["Trop de champs"]]);
  const yesno = await question(prisma, mt, 3, "YESNO", "Recommanderiez-vous l'appli ?");
  await answer(yesno.id, [true, true, false]);
  const text = await question(prisma, mt, 4, "TEXT", "Une remarque ?");
  await answer(
    text.id,
    Array.from({ length: 12 }, (_, i) => `Remarque ${i + 1}`),
  );

  // La question « téléphone » est modifiée après les premières réponses : version 2.
  await prisma.question.update({
    where: { id: single.id },
    data: { prompt: "Votre appareil ?", options: ["iPhone", "Android", "Tablette"], version: 2 },
  });
  await answer(single.id, ["Tablette"]);

  await page.goto(`/app/campaigns/${campaign.id}/results`);
  const card = (prompt: string) => page.getByTestId("question-result").filter({ hasText: prompt });

  // RATING : moyenne (5 + 4 + 4 + 1) / 4 = 3,5, une passée.
  await expect(card("L'inscription").getByTestId("rating-mean")).toHaveText(
    t("web.results.rating.meanValue", { mean: "3,5" }),
  );
  await expect(card("L'inscription")).toContainText(t("web.results.skipped.one"));
  await expect(card("L'inscription").getByRole("table")).toContainText(
    `${t("web.results.rating.scale", { rating: 4 })}250 %`,
  );

  // SINGLE : deux versions, la plus récente d'abord, chacune avec ses choix.
  const device = card("Votre appareil ?");
  await expect(device.getByTestId("result-version")).toHaveCount(2);
  await expect(device.getByText(t("web.results.versions.current"))).toBeVisible();
  await expect(device.getByText(t("web.results.versions.previous", { version: 1 }))).toBeVisible();
  await expect(
    device.getByText(t("web.results.versions.previousPrompt", { prompt: "Votre téléphone ?" })),
  ).toBeVisible();
  const [v2, v1] = [device.locator('[data-version="2"]'), device.locator('[data-version="1"]')];
  await expect(v2.getByRole("table")).toContainText("Tablette1100 %");
  await expect(v1.getByRole("table")).toContainText("Android267 %");
  await expect(v1.getByRole("table")).not.toContainText("Tablette");

  // MULTI : parts sur 2 répondants.
  await expect(card("gêné")).toContainText(t("web.results.multiHint", { count: 2 }));
  await expect(card("gêné").getByRole("table")).toContainText("Trop de champs2100 %");

  // YESNO : barre empilée et légende.
  await expect(card("Recommanderiez")).toContainText("67 %");
  await expect(card("Recommanderiez").getByRole("table")).toContainText(
    `${t("web.results.no")}133 %`,
  );

  // TEXT : 10 par page, les plus récentes d'abord.
  const remarks = card("Une remarque ?");
  await expect(remarks.getByTestId("text-answer")).toHaveCount(10);
  await expect(remarks.getByTestId("text-answer").first()).toHaveText("Remarque 12");
  await remarks.getByRole("button", { name: t("web.results.text.older") }).click();
  await expect(remarks.getByTestId("text-answer")).toHaveText(["Remarque 2", "Remarque 1"]);

  await page.screenshot({ path: "test-results/results-page.png", fullPage: true });
});

test("sans réponse, l'onglet le dit", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await page.goto(`/app/campaigns/${campaign.id}/results`);
  await expect(page.getByText(t("web.results.empty"))).toBeVisible();
});
