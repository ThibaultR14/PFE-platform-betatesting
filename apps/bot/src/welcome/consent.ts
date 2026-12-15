import { acceptConsent as accept, type ConsentResult, type PrismaClient } from "@microbeta/db";

export type { ConsentResult };

/** Clic sur « J'accepte de participer » dans Discord. Règles partagées avec le site (#107). */
export function acceptConsent(
  prisma: PrismaClient,
  testerId: string,
  discordUserId: string,
  now?: Date,
): Promise<ConsentResult> {
  return accept(prisma, testerId, { discordUserId }, now);
}
