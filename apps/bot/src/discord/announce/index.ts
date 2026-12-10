import type { PrismaClient } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { announceableCampaigns, recordAnnouncement } from "../../announce/announce";
import { participate } from "../../announce/participate";
import type { AnnounceDeps } from "./handlers";

export { announceComponents, checkAnnounce, type AnnounceDeps } from "./handlers";

/** Dépendances de `/annonce-campagne` et du bouton « Participer », liées à la BDD et à pg-boss. */
export function createAnnounceDeps(
  prisma: PrismaClient,
  jobs: JobSender,
  webUrl: string | null,
): AnnounceDeps {
  return {
    campaigns: (discordUserId) => announceableCampaigns(prisma, discordUserId),
    announce: (request) => recordAnnouncement(prisma, request),
    participate: (request) => participate({ prisma, jobs }, request),
    webUrl,
  };
}
