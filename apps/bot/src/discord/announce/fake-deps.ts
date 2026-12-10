import { vi } from "vitest";
import type { AnnounceableCampaign, Announcement, AnnounceRequest } from "../../announce/announce";
import type { ParticipateRequest, ParticipateResult } from "../../announce/participate";
import type { AnnounceDeps } from "./handlers";

/** Annonce d'une campagne de 3 micro-tests (fichier importé uniquement par les *.test.ts). */
export function fakeAnnouncement(patch: Partial<Announcement> = {}): Announcement {
  return {
    campaignId: "campaign-1",
    campaignName: "Appli de covoiturage",
    ownerName: "Léa",
    productDescription: "Covoiturage entre étudiants du campus.",
    productUrl: "https://covoit.example",
    deadline: new Date("2026-12-24T23:00:00Z"),
    duration: { count: 3, minutesPerTest: 5, totalMinutes: 15 },
    ...patch,
  };
}

/** Fausses dépendances de `/annonce-campagne` et du bouton « Participer ». */
export function fakeAnnounceDeps(
  options: {
    campaigns?: AnnounceableCampaign[];
    announcement?: Announcement | null;
    participated?: ParticipateResult;
  } = {},
) {
  const campaigns = vi.fn(async (_discordUserId: string) => options.campaigns ?? []);
  const announce = vi.fn(async (_request: AnnounceRequest) =>
    options.announcement === undefined ? fakeAnnouncement() : options.announcement,
  );
  const participate = vi.fn(
    async (_request: ParticipateRequest): Promise<ParticipateResult> =>
      options.participated ?? { status: "unknownCampaign" },
  );
  const deps: AnnounceDeps = {
    campaigns,
    announce,
    participate,
    webUrl: "https://microbeta.example",
  };
  return { deps, campaigns, announce, participate };
}
