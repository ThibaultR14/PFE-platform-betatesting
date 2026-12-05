import { readFile } from "node:fs/promises";
import { CSV_BOM, questionSnapshot } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { campaignWith } from "./support/data";
import { expect, test } from "./support/fixtures";

test("« Exporter en CSV » télécharge les réponses, lisibles par Excel", async ({
  page,
  owner,
  prisma,
}) => {
  const { campaign, microTests } = await campaignWith(prisma, owner.id, ["Inscription"]);
  const mt = microTests[0]!;
  const question = await prisma.question.create({
    data: {
      microTestId: mt.id,
      position: 0,
      type: "MULTI",
      prompt: "Qu'est-ce qui vous a gêné ?",
      options: ["Lent", "Confus"],
    },
  });
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: `e2e-x-${Date.now()}`,
      displayName: "Zoé",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: mt.id,
      status: "COMPLETED",
      scheduledAt: new Date(),
      sentAt: new Date(),
    },
  });
  await prisma.answer.create({
    data: {
      assignmentId: assignment.id,
      questionId: question.id,
      questionSnapshot: questionSnapshot(question),
      value: ["Lent", "Confus"],
      channel: "DISCORD",
    },
  });

  await page.goto(`/app/campaigns/${campaign.id}/results`);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("link", { name: t("web.results.export.button") }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(
    /^reponses-appli-de-covoiturage-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const content = await readFile((await download.path())!, "utf8");
  expect(content.startsWith(CSV_BOM)).toBe(true);
  const [header, line] = content.slice(1).split("\r\n");
  expect(header).toBe(
    ["tester", "microTest", "question", "type", "version", "answer", "skipped", "channel", "date"]
      .map((k) => t(`web.results.export.headers.${k as "tester"}`))
      .join(";"),
  );
  expect(line).toMatch(
    /^Zoé;Inscription;Qu'est-ce qui vous a gêné \?;Choix multiple;1;Lent \| Confus;;Discord;\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/,
  );
});

test("l'export d'une campagne d'un autre porteur renvoie 404", async ({ page, prisma, owner }) => {
  const other = await prisma.user.create({
    data: { discordId: `e2e-other-${Date.now()}`, name: "Autre" },
  });
  try {
    const { campaign } = await campaignWith(prisma, other.id, []);
    const response = await page.request.get(`/app/campaigns/${campaign.id}/export`);
    expect(response.status()).toBe(404);
    expect(owner.id).not.toBe(other.id);
  } finally {
    await prisma.user.delete({ where: { id: other.id } });
  }
});

test("sans réponse, pas de bouton d'export", async ({ page, owner, prisma }) => {
  const { campaign } = await campaignWith(prisma, owner.id, ["Inscription"]);
  await page.goto(`/app/campaigns/${campaign.id}/results`);
  await expect(page.getByText(t("web.results.empty"))).toBeVisible();
  await expect(page.getByRole("link", { name: t("web.results.export.button") })).toHaveCount(0);
});
