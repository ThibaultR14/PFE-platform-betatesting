import "server-only";
import {
  campaignOver,
  durationSummary,
  EMAIL_LINK_TTL_DAYS,
  mayAskOwner,
  OPEN_ASSIGNMENT_STATUSES,
  PENDING_ASSIGNMENT_STATUS,
  SENDABLE_TESTER_STATUS,
  signTesterLink,
  testerJourney,
  TESTER_PAGE_PATH,
  verifyParticipationLink,
  type DurationSummary,
  type TesterAction,
  type TesterQuestionError,
} from "@microbeta/core";
import {
  acceptConsent,
  askOwner,
  changeTesterStatus,
  getPrisma,
  lookupNextNow,
  type CampaignStatus,
  type TesterStatus,
} from "@microbeta/db";

/*
 * Page « Ma participation » d'un testeur par email (`/participation/<jeton>`, #107) : ce que les
 * boutons du bot font dans Discord. Le lien signé de ses emails identifie le testeur.
 *
 * Ouvrir la page ne change jamais rien : certaines messageries ouvrent les liens des emails pour les
 * analyser. Accord, pause, arrêt… passent tous par un bouton, donc par une server action.
 */

/**
 * L'id du testeur désigné par le jeton, ou `null` : lien expiré ou modifié, données supprimées, ou
 * testeur Discord (il a les boutons du bot, aucun lien de ce type n'est signé pour lui).
 */
async function testerFromLink(token: string, secret: string, now: Date): Promise<string | null> {
  const testerId = await verifyParticipationLink(token, secret, now);
  if (!testerId) return null;
  const tester = await getPrisma().tester.findUnique({
    where: { id: testerId },
    select: { channel: true },
  });
  return tester?.channel === "EMAIL" ? testerId : null;
}

/** Page où répondre à ce micro-test. Même durée de validité que les liens des emails. */
async function microTestPath(
  testerId: string,
  assignmentId: string,
  secret: string,
  now: Date,
): Promise<string> {
  const token = await signTesterLink({ testerId, assignmentId }, secret, now, EMAIL_LINK_TTL_DAYS);
  return `${TESTER_PAGE_PATH}/${token}`;
}

export interface Participation {
  testerName: string;
  testerStatus: TesterStatus;
  campaign: {
    name: string;
    ownerName: string;
    status: CampaignStatus;
    productDescription: string;
    productUrl: string | null;
    deadline: Date | null;
    /** Terminée, ou date limite passée. */
    over: boolean;
    duration: DurationSummary;
  };
  progress: { completed: number; total: number; remaining: number };
  /** Micro-test commencé ou reçu, à finir. */
  current: { title: string; href: string } | null;
  /** Envoi du micro-test suivant, s'il est planifié avant la date limite. */
  nextAt: Date | null;
  /** Le suivant peut être ouvert tout de suite (`core.nextNowDecision`). */
  canStartNext: boolean;
  mayAsk: boolean;
}

/** Ce que la page affiche, ou `null` si le lien ne vaut rien (sans dire pourquoi). */
export async function openParticipation(
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<Participation | null> {
  const testerId = await testerFromLink(token, secret, now);
  if (!testerId) return null;
  const prisma = getPrisma();
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    select: {
      displayName: true,
      status: true,
      assignments: {
        select: {
          id: true,
          microTestId: true,
          status: true,
          scheduledAt: true,
          currentQuestionIdx: true,
        },
      },
      campaign: {
        select: {
          name: true,
          status: true,
          productDescription: true,
          productUrl: true,
          deadline: true,
          owner: { select: { name: true } },
          microTests: {
            select: {
              id: true,
              position: true,
              archivedAt: true,
              title: true,
              estimatedMinutes: true,
            },
          },
        },
      },
    },
  });
  if (!tester) return null;

  const { campaign, assignments } = tester;
  const { owner, microTests, ...campaignFields } = campaign;
  const over = campaignOver(campaign, now);
  const journey = testerJourney(microTests, assignments, campaign.deadline);
  const currentId = journey.current?.microTest.id;
  const currentAssignment = assignments.find((a) => a.microTestId === currentId);
  const next = await lookupNextNow(prisma, testerId, "link", now);

  return {
    testerName: tester.displayName,
    testerStatus: tester.status,
    campaign: {
      ...campaignFields,
      ownerName: owner.name,
      over,
      duration: durationSummary(microTests),
    },
    progress: {
      completed: journey.completed,
      total: journey.total,
      remaining: journey.remaining,
    },
    current:
      journey.current && currentAssignment
        ? {
            title: journey.current.microTest.title,
            href: await microTestPath(testerId, currentAssignment.id, secret, now),
          }
        : null,
    nextAt: journey.nextAt,
    canStartNext: next.status === "decided" && next.decision.kind === "send",
    mayAsk: mayAskOwner(tester.status),
  };
}

/** Un lien qui ne vaut plus rien : la page rechargée affiche le message. */
type InvalidLink = { status: "invalid" };

/**
 * « J'accepte de participer ». Le clic prouve aussi que l'adresse est bien celle du testeur : le
 * lien n'est que dans le mail de confirmation.
 */
export async function acceptParticipation(
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<{ status: "accepted" | "optedOut" } | InvalidLink> {
  const testerId = await testerFromLink(token, secret, now);
  if (!testerId) return { status: "invalid" };
  const result = await acceptConsent(getPrisma(), testerId, "link", now);
  switch (result) {
    case "accepted":
    case "alreadyAccepted":
      return { status: "accepted" };
    case "optedOut":
      return { status: "optedOut" };
    case "notYou":
    case "unknownTester":
      return { status: "invalid" };
  }
}

/** Pause, reprise ou arrêt. `done` aussi quand c'était déjà fait (double clic, page ancienne). */
export async function changeParticipation(
  token: string,
  secret: string,
  action: TesterAction,
  now: Date = new Date(),
): Promise<{ status: "done" | "notAllowed" } | InvalidLink> {
  const testerId = await testerFromLink(token, secret, now);
  if (!testerId) return { status: "invalid" };
  const result = await changeTesterStatus(getPrisma(), testerId, "link", action);
  switch (result.status) {
    case "changed":
    case "unchanged":
      return { status: "done" };
    case "notAllowed":
      return { status: "notAllowed" };
    case "notYou":
    case "unknownTester":
      return { status: "invalid" };
  }
}

/** Question au porteur. Elle arrive dans sa boîte de réception, et sa réponse repart par email. */
export async function askFromParticipation(
  token: string,
  secret: string,
  body: unknown,
  now: Date = new Date(),
): Promise<
  { status: "asked" | "notAllowed" } | { status: "error"; error: TesterQuestionError } | InvalidLink
> {
  const testerId = await testerFromLink(token, secret, now);
  if (!testerId) return { status: "invalid" };
  const result = await askOwner(getPrisma(), testerId, "link", body);
  switch (result.status) {
    case "asked":
    case "notAllowed":
      return { status: result.status };
    case "invalid":
      return { status: "error", error: result.error };
    case "notYou":
    case "unknownTester":
      return { status: "invalid" };
  }
}

/**
 * « Micro-test suivant » : ouvre le suivant sans attendre le délai, comme `/suivant` dans Discord
 * (#105), mais tout de suite sur le site, sans email. L'assignment passe `SENT` par une mise à jour
 * conditionnelle : si le bot l'envoie au même moment, un seul des deux l'emporte et la page est la
 * même. Les relances partent de maintenant.
 *
 * Un micro-test déjà en cours est rouvert : c'est aussi ce que voit un double clic.
 */
export async function startNextMicroTest(
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<{ status: "open"; path: string } | { status: "unavailable" } | InvalidLink> {
  const testerId = await testerFromLink(token, secret, now);
  if (!testerId) return { status: "invalid" };
  const prisma = getPrisma();

  const lookup = await lookupNextNow(prisma, testerId, "link", now);
  if (lookup.status !== "decided") return { status: "invalid" };
  if (lookup.decision.kind === "send") {
    await prisma.assignment.updateMany({
      where: {
        id: lookup.decision.assignmentId,
        status: PENDING_ASSIGNMENT_STATUS,
        // Revérifié ici : une pause ou un arrêt a pu passer depuis la lecture.
        tester: { status: SENDABLE_TESTER_STATUS },
      },
      data: { status: "SENT", sentAt: now, scheduledAt: now, currentQuestionIdx: 0 },
    });
  } else if (lookup.decision.kind !== "inProgress") {
    return { status: "unavailable" };
  }

  const open = await prisma.assignment.findFirst({
    where: { testerId, status: { in: [...OPEN_ASSIGNMENT_STATUSES] } },
    orderBy: { sentAt: "desc" },
    select: { id: true },
  });
  if (!open) return { status: "unavailable" };
  return { status: "open", path: await microTestPath(testerId, open.id, secret, now) };
}
