import { askOwner as ask, type AskResult, type PrismaClient } from "@microbeta/db";

export type { AskResult };

export interface AskRequest {
  testerId: string;
  /** Le compte Discord qui a envoyé la fenêtre : il doit être celui du testeur. */
  discordUserId: string;
  /** Le texte saisi, pas encore validé. */
  body: string;
}

/** Question posée depuis Discord (❓ ou `/question`). Règles partagées avec le site (#107). */
export function askOwner(
  prisma: PrismaClient,
  { testerId, discordUserId, body }: AskRequest,
): Promise<AskResult> {
  return ask(prisma, testerId, { discordUserId }, body);
}
