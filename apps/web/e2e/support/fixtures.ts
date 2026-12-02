import { test as base, expect } from "@playwright/test";
import { createPrismaClient, type PrismaClient } from "@microbeta/db";
import { encode } from "next-auth/jwt";
import { E2E_AUTH_SECRET, SESSION_COOKIE, e2eDatabaseUrl } from "./env";

export interface E2EOwner {
  id: string;
  name: string;
}

interface Fixtures {
  /** Un porteur neuf en BDD, connecté dans le navigateur (cookie de session signé). */
  owner: E2EOwner;
}

interface WorkerFixtures {
  prisma: PrismaClient;
}

export const test = base.extend<Fixtures, WorkerFixtures>({
  prisma: [
    // Playwright lit la déstructuration du 1er argument pour trouver les dépendances : {} = aucune.
    // eslint-disable-next-line no-empty-pattern
    async ({}, provide) => {
      const prisma = createPrismaClient(e2eDatabaseUrl());
      await provide(prisma);
      await prisma.$disconnect();
    },
    { scope: "worker" },
  ],

  owner: async ({ prisma, context, baseURL }, provide, testInfo) => {
    const suffix = `${Date.now()}${testInfo.workerIndex}${Math.floor(Math.random() * 1000)}`;
    const user = await prisma.user.create({
      data: { discordId: `e2e-${suffix}`, name: `Porteur E2E ${suffix.slice(-4)}` },
    });
    const token = await encode({
      token: { sub: user.id, name: user.name },
      secret: E2E_AUTH_SECRET,
      salt: SESSION_COOKIE,
    });
    await context.addCookies([{ name: SESSION_COOKIE, value: token, url: baseURL ?? "" }]);

    await provide({ id: user.id, name: user.name });

    // Supprime aussi ses campagnes (cascade).
    await prisma.user.delete({ where: { id: user.id } });
  },
});

export { expect };
