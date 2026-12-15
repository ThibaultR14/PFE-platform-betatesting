import type { TesterAction } from "@microbeta/core";
import {
  changeTesterStatus as changeStatus,
  type ChangeStatusResult,
  type PrismaClient,
} from "@microbeta/db";

export type { ChangeStatusResult };

/** Pause, reprise ou stop demandé depuis Discord. Règles partagées avec le site (#107). */
export function changeTesterStatus(
  prisma: PrismaClient,
  testerId: string,
  discordUserId: string,
  action: TesterAction,
): Promise<ChangeStatusResult> {
  return changeStatus(prisma, testerId, { discordUserId }, action);
}
