import type { PrismaClient } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { askOwner } from "../../question/ask";
import { sendNextNow } from "../../tester/next-now";
import { loadTesterOverview, ongoingCampaigns } from "../../tester/overview";
import { changeTesterStatus } from "../../tester/status";
import type { TesterDeps } from "./handlers";

export { testerComponents, type TesterDeps } from "./handlers";

/** Dépendances des boutons de base et des commandes, liées à la BDD. */
export function createTesterDeps(
  prisma: PrismaClient,
  jobs: JobSender,
  webUrl: string | null,
): TesterDeps {
  return {
    overview: (testerId) => loadTesterOverview(prisma, testerId),
    changeStatus: (testerId, discordUserId, action) =>
      changeTesterStatus(prisma, testerId, discordUserId, action),
    ongoing: (discordUserId) => ongoingCampaigns(prisma, discordUserId),
    ask: (testerId, discordUserId, body) => askOwner(prisma, { testerId, discordUserId, body }),
    nextNow: (testerId, discordUserId) => sendNextNow({ prisma, jobs }, testerId, discordUserId),
    webUrl,
  };
}
