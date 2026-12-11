import type { TesterAction } from "@microbeta/core";
import { vi } from "vitest";
import type { AskResult } from "../../question/ask";
import type { NextNowResult } from "../../tester/next-now";
import type { OngoingCampaign, TesterOverview } from "../../tester/overview";
import type { ChangeStatusResult } from "../../tester/status";
import type { TesterDeps } from "./handlers";

/** Testeur des fausses dépendances (fichier importé uniquement par les *.test.ts). */
export const FAKE_TESTER_DISCORD_ID = "300000000000000001";

/** Aperçu d'un testeur actif d'une campagne de 3 micro-tests, dont le 1er terminé. */
export function fakeOverview(patch: Partial<TesterOverview> = {}): TesterOverview {
  return {
    testerId: "tester-1",
    discordUserId: FAKE_TESTER_DISCORD_ID,
    status: "ACTIVE",
    campaign: {
      name: "Appli de covoiturage",
      status: "ACTIVE",
      productDescription: "Covoiturage entre étudiants du campus.",
      productUrl: "https://covoit.example",
      deadline: new Date("2026-12-24T23:00:00Z"),
      cadenceHours: 48,
      ownerName: "Léa",
    },
    microTests: [1, 2, 3].map((position) => ({
      id: `mt${position}`,
      position,
      archivedAt: null,
      title: `Micro-test ${position}`,
      estimatedMinutes: 5,
      questionCount: 4,
    })),
    assignments: [
      {
        microTestId: "mt1",
        status: "COMPLETED",
        scheduledAt: new Date("2026-12-01T10:00:00Z"),
        currentQuestionIdx: 4,
      },
      {
        microTestId: "mt2",
        status: "SCHEDULED",
        scheduledAt: new Date("2026-12-09T10:00:00Z"),
        currentQuestionIdx: 0,
      },
    ],
    ...patch,
  };
}

export function fakeCampaign(patch: Partial<OngoingCampaign> = {}): OngoingCampaign {
  return {
    testerId: "tester-1",
    status: "ACTIVE",
    campaignName: "Appli de covoiturage",
    ownerName: "Léa",
    ...patch,
  };
}

/** Fausses dépendances des boutons de base et des commandes. */
export function fakeTesterDeps(
  options: {
    overview?: TesterOverview | null;
    result?: ChangeStatusResult;
    campaigns?: OngoingCampaign[];
    asked?: AskResult;
    next?: NextNowResult;
  } = {},
) {
  const overview = vi.fn(async (_testerId: string) =>
    options.overview === undefined ? fakeOverview() : options.overview,
  );
  const changeStatus = vi.fn(
    async (_testerId: string, _discordUserId: string, _action: TesterAction) =>
      options.result ?? { status: "unknownTester" as const },
  );
  const ongoing = vi.fn(async (_discordUserId: string) => options.campaigns ?? []);
  const ask = vi.fn(
    async (_testerId: string, _discordUserId: string, body: string): Promise<AskResult> =>
      options.asked ?? {
        status: "asked",
        body: body.trim(),
        campaignName: "Appli de covoiturage",
        ownerName: "Léa",
      },
  );
  const nextNow = vi.fn(
    async (_testerId: string, _discordUserId: string): Promise<NextNowResult> =>
      options.next ?? {
        status: "decided",
        outcome: { kind: "sent" },
        testerStatus: "ACTIVE",
        campaignName: "Appli de covoiturage",
        ownerName: "Léa",
      },
  );
  const deps: TesterDeps = {
    overview,
    changeStatus,
    ongoing,
    ask,
    nextNow,
    webUrl: "https://microbeta.example",
    now: () => new Date("2026-12-07T10:00:00Z"),
  };
  return { deps, overview, changeStatus, ongoing, ask, nextNow };
}
