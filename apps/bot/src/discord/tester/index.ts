import type { PrismaClient } from "@microbeta/db";
import { loadTesterOverview, ongoingCampaigns } from "../../tester/overview";
import { changeTesterStatus } from "../../tester/status";
import type { TesterDeps } from "./handlers";

export { testerComponents, type TesterDeps } from "./handlers";

/** Dépendances des boutons de base et des commandes, liées à la BDD. */
export function createTesterDeps(prisma: PrismaClient, webUrl: string | null): TesterDeps {
  return {
    overview: (testerId) => loadTesterOverview(prisma, testerId),
    changeStatus: (testerId, discordUserId, action) =>
      changeTesterStatus(prisma, testerId, discordUserId, action),
    ongoing: (discordUserId) => ongoingCampaigns(prisma, discordUserId),
    webUrl,
  };
}
