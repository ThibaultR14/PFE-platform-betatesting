import { generateInviteCode } from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { expect, type Page } from "@playwright/test";

/** Une campagne du porteur, avec des micro-tests aux titres donnés (positions 0, 1, 2…). */
export async function campaignWith(prisma: PrismaClient, ownerId: string, titles: string[]) {
  const campaign = await prisma.campaign.create({
    data: {
      ownerId,
      name: "Appli de covoiturage",
      productDescription: "Une appli de covoiturage entre étudiants.",
      inviteCode: generateInviteCode(),
    },
  });
  const microTests = [];
  for (const [position, title] of titles.entries()) {
    microTests.push(
      await prisma.microTest.create({ data: { campaignId: campaign.id, position, title } }),
    );
  }
  return { campaign, microTests };
}

/** Un testeur actif à qui le micro-test a été envoyé. */
export async function sendMicroTest(prisma: PrismaClient, campaignId: string, microTestId: string) {
  const tester = await prisma.tester.create({
    data: {
      campaignId,
      discordUserId: `e2e-${Date.now()}${Math.floor(Math.random() * 1000)}`,
      displayName: "Alice",
      source: "INVITE_LINK",
      status: "ACTIVE",
    },
  });
  return prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId,
      status: "SENT",
      scheduledAt: new Date(),
      sentAt: new Date(),
    },
  });
}

/**
 * Déplace au clavier l'élément dont la poignée s'appelle `handle`, de `from` à `to` (places 1…n),
 * en attendant l'annonce du lecteur d'écran entre deux touches (dnd-kit a fini le déplacement).
 */
export async function moveWithKeyboard(
  page: Page,
  {
    handle,
    title,
    from,
    to,
    total,
  }: { handle: string; title: string; from: number; to: number; total: number },
) {
  const announced = async (key: "start" | "over", position: number) => {
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: t(`web.ui.dnd.${key}`, { title, position, total }) }),
    ).toHaveCount(1);
    // dnd-kit n'écoute les touches qu'au tour suivant de la boucle d'événements après le début du
    // déplacement (`setTimeout` dans son KeyboardSensor). Sur une machine chargée (CI), une flèche
    // envoyée juste après l'annonce était perdue. Un `setTimeout(0)` programmé maintenant passe
    // après le sien : quand il a tourné, l'écoute est en place.
    await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 0)));
  };
  await page.getByRole("button", { name: handle }).focus();
  await page.keyboard.press("Space");
  await announced("start", from);
  const step = to < from ? -1 : 1;
  for (let position = from + step; position !== to + step; position += step) {
    await page.keyboard.press(step < 0 ? "ArrowUp" : "ArrowDown");
    await announced("over", position);
  }
  await page.keyboard.press("Space");
}
