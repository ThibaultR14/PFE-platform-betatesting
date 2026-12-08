import { t } from "@microbeta/i18n";
import { expect, test } from "./support/fixtures";

// En local, le serveur E2E tourne sous `next dev` : la connexion de dev existe.
// En CI, il tourne sur un build de production (`next start`) : elle ne doit pas exister.
const isProductionBuild = !!process.env.CI;

test("en local, on se connecte sous l'identité d'un porteur de la BDD", async ({
  page,
  prisma,
}) => {
  test.skip(isProductionBuild, "connexion de dev absente d'un build de production");
  const user = await prisma.user.create({
    data: { discordId: `e2e-dev-${Date.now()}`, name: `Porteur dev ${Date.now() % 10000}` },
  });

  try {
    await page.goto("/connexion");
    await expect(page.getByTestId("dev-login")).toBeVisible();
    await page.getByRole("button", { name: t("web.signIn.dev.as", { name: user.name }) }).click();

    await expect(page).toHaveURL(/\/app\/campaigns$/);
    await expect(page.getByTestId("owner-name")).toHaveText(user.name);
  } finally {
    await prisma.user.delete({ where: { id: user.id } });
  }
});

test("un build de production n'a pas de connexion de dev", async ({ page, request }) => {
  test.skip(!isProductionBuild, "vérifié sur le build de production de la CI");

  await page.goto("/connexion");
  await expect(page.getByTestId("dev-login")).toHaveCount(0);
  const providers = (await (await request.get("/api/auth/providers")).json()) as Record<
    string,
    unknown
  >;
  expect(Object.keys(providers)).toEqual(["discord"]);
});
