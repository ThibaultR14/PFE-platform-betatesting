import {
  firstAssignment,
  mayAskOwner,
  nextNowDecision,
  OPEN_ASSIGNMENT_STATUSES,
  parseTesterQuestion,
  testerActionOutcome,
  testerTransition,
  type NextNowDecision,
  type NextNowMicroTest,
  type TesterAction,
  type TesterQuestionError,
} from "@microbeta/core";
import type { PrismaClient } from "./generated/prisma/client";
import type { TesterStatus } from "./generated/prisma/enums";

/*
 * Ce qu'un testeur fait lui-même : donner son accord, faire une pause, reprendre, arrêter, poser une
 * question au porteur, demander le micro-test suivant. Partagé par le bot (boutons et commandes
 * Discord) et le site (page « Ma participation » des testeurs par email, #107) : les mêmes règles,
 * quel que soit le canal.
 */

/**
 * Qui agit :
 * - `{ discordUserId }` : le compte Discord qui a cliqué, comparé à celui du testeur (un bouton peut
 *   être vu par quelqu'un d'autre) ;
 * - `"link"` : un lien signé, déjà vérifié par l'appelant, désigne ce testeur.
 */
export type TesterActor = { discordUserId: string } | "link";

/** Refus communs : le testeur n'existe plus (données supprimées), ou ce n'est pas lui qui agit. */
export type TesterRefusal = { status: "notYou" } | { status: "unknownTester" };

function isActor(tester: { discordUserId: string | null }, actor: TesterActor): boolean {
  return actor === "link" || tester.discordUserId === actor.discordUserId;
}

// ---------- Accord ----------

/**
 * Résultat d'un clic sur « J'accepte de participer » :
 * - `accepted` : l'accord vient d'être enregistré (et le premier micro-test planifié) ;
 * - `alreadyAccepted` : l'accord était déjà enregistré (double clic, ancien message…) ;
 * - `optedOut` : le testeur a quitté la campagne, on ne le réinscrit pas ;
 * - `notYou` : la personne qui clique n'est pas le testeur invité ;
 * - `unknownTester` : le testeur n'existe plus (données supprimées).
 */
export type ConsentResult =
  "accepted" | "alreadyAccepted" | "optedOut" | "notYou" | "unknownTester";

/**
 * Enregistre l'accord du testeur et planifie son premier micro-test, une seule fois.
 * Deux clics simultanés : la mise à jour conditionnelle verrouille la ligne du testeur, le second
 * clic attend la fin du premier puis ne trouve plus de testeur sans accord, et ne fait rien.
 * La contrainte unique `(testerId, microTestId)` d'`Assignment` sert de seconde barrière.
 */
export async function acceptConsent(
  prisma: PrismaClient,
  testerId: string,
  actor: TesterActor,
  now: Date = new Date(),
): Promise<ConsentResult> {
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    select: { discordUserId: true, campaignId: true },
  });
  if (!tester) return "unknownTester";
  if (!isActor(tester, actor)) return "notYou";

  return prisma.$transaction(async (tx) => {
    const { count } = await tx.tester.updateMany({
      where: { id: testerId, status: "INVITED", consentAt: null },
      data: { status: "ACTIVE", consentAt: now },
    });
    if (count === 0) {
      const current = await tx.tester.findUnique({
        where: { id: testerId },
        select: { status: true },
      });
      if (!current) return "unknownTester";
      return current.status === "OPTED_OUT" ? "optedOut" : "alreadyAccepted";
    }

    const microTests = await tx.microTest.findMany({
      where: { campaignId: tester.campaignId, archivedAt: null },
      select: { id: true, position: true, archivedAt: true },
    });
    const planned = firstAssignment(microTests, now);
    if (planned) {
      await tx.assignment.createMany({
        data: [{ testerId, microTestId: planned.microTestId, scheduledAt: planned.scheduledAt }],
        skipDuplicates: true,
      });
    }
    return "accepted";
  });
}

// ---------- Pause, reprise, stop ----------

/**
 * Résultat d'une pause, d'une reprise ou d'un stop demandé par le testeur :
 * - `changed` : le statut vient de changer ;
 * - `unchanged` : il était déjà dans le statut visé (double clic, ancien panneau…) ;
 * - `notAllowed` : l'action n'a pas de sens dans son statut (pause d'un testeur inactif…) ;
 * - `notYou`, `unknownTester` : voir `TesterRefusal`.
 * `testerStatus` est le statut après l'opération.
 */
export type ChangeStatusResult =
  | {
      status: "changed" | "unchanged" | "notAllowed";
      testerStatus: TesterStatus;
      campaignName: string;
      ownerName: string;
    }
  | TesterRefusal;

/**
 * Pause, reprise ou stop, demandé par le testeur lui-même.
 * La mise à jour est conditionnelle (`status IN from`) : deux clics simultanés ne font qu'un
 * changement, et un statut modifié entre la lecture et l'écriture (relance, envoi refusé) n'est pas
 * écrasé. Le scheduler, `send-microtest` et `recordAnswer` lisent le statut.
 * Une reprise (depuis une pause ou une inactivité) remet aussi à zéro les relances du micro-test en
 * cours (#26) : le cycle repart, et la relance 1 repose la question en cours si son délai est
 * passé. Sans cela, un testeur repris après deux relances repasserait inactif à la minute suivante.
 */
export async function changeTesterStatus(
  prisma: PrismaClient,
  testerId: string,
  actor: TesterActor,
  action: TesterAction,
): Promise<ChangeStatusResult> {
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    select: {
      discordUserId: true,
      status: true,
      campaign: { select: { name: true, owner: { select: { name: true } } } },
    },
  });
  if (!tester) return { status: "unknownTester" };
  if (!isActor(tester, actor)) return { status: "notYou" };
  const names = { campaignName: tester.campaign.name, ownerName: tester.campaign.owner.name };

  const outcome = testerActionOutcome(tester.status, action);
  if (outcome.kind !== "change") {
    return { status: outcome.kind, testerStatus: tester.status, ...names };
  }

  const { from, to } = testerTransition(action);
  const changed = await prisma.$transaction(async (tx) => {
    const { count } = await tx.tester.updateMany({
      where: { id: testerId, status: { in: [...from] } },
      data: { status: to },
    });
    if (count > 0 && action === "resume") {
      await tx.assignment.updateMany({
        where: { testerId, status: { in: [...OPEN_ASSIGNMENT_STATUSES] } },
        data: { reminderCount: 0 },
      });
    }
    return count > 0;
  });
  if (changed) return { status: "changed", testerStatus: to, ...names };

  // Le statut a changé entre la lecture et la mise à jour : on décrit l'état actuel.
  const current = await prisma.tester.findUnique({
    where: { id: testerId },
    select: { status: true },
  });
  if (!current) return { status: "unknownTester" };
  const now = testerActionOutcome(current.status, action);
  return {
    status: now.kind === "unchanged" ? "unchanged" : "notAllowed",
    testerStatus: current.status,
    ...names,
  };
}

// ---------- Question au porteur ----------

/**
 * Ce qu'a donné la question :
 * - `asked` : `TesterQuestion` `OPEN` créée, visible dans la boîte de réception du porteur ;
 * - `invalid` : texte vide ou trop long ;
 * - `notAllowed` : le testeur ne peut pas poser de question (désinscrit, pas d'accord) ;
 * - `notYou`, `unknownTester` : voir `TesterRefusal`.
 */
export type AskResult =
  | { status: "asked"; body: string; campaignName: string; ownerName: string }
  | { status: "invalid"; error: TesterQuestionError }
  | { status: "notAllowed"; testerStatus: TesterStatus; campaignName: string }
  | TesterRefusal;

/** Enregistre la question d'un testeur pour le porteur de sa campagne. `body` : le texte tel quel. */
export async function askOwner(
  prisma: PrismaClient,
  testerId: string,
  actor: TesterActor,
  body: unknown,
): Promise<AskResult> {
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    select: {
      discordUserId: true,
      status: true,
      campaign: { select: { name: true, owner: { select: { name: true } } } },
    },
  });
  if (!tester) return { status: "unknownTester" };
  if (!isActor(tester, actor)) return { status: "notYou" };

  const { campaign } = tester;
  if (!mayAskOwner(tester.status)) {
    return { status: "notAllowed", testerStatus: tester.status, campaignName: campaign.name };
  }
  const parsed = parseTesterQuestion(body);
  if (!parsed.ok) return { status: "invalid", error: parsed.error };

  await prisma.testerQuestion.create({ data: { testerId, body: parsed.value } });
  return {
    status: "asked",
    body: parsed.value,
    campaignName: campaign.name,
    ownerName: campaign.owner.name,
  };
}

// ---------- Micro-test suivant, sans attendre le délai ----------

export type NextNowLookup =
  | {
      status: "decided";
      decision: NextNowDecision<NextNowMicroTest>;
      testerStatus: TesterStatus;
      campaignName: string;
      ownerName: string;
    }
  | TesterRefusal;

/**
 * Lit le testeur et applique `core.nextNowDecision` (#105). Ne change rien : le bot place ensuite la
 * tâche d'envoi, le site ouvre le micro-test tout de suite.
 */
export async function lookupNextNow(
  prisma: PrismaClient,
  testerId: string,
  actor: TesterActor,
  now: Date = new Date(),
): Promise<NextNowLookup> {
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    select: {
      discordUserId: true,
      status: true,
      consentAt: true,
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
          deadline: true,
          owner: { select: { name: true } },
          microTests: {
            select: {
              id: true,
              position: true,
              archivedAt: true,
              title: true,
              _count: { select: { questions: { where: { archivedAt: null } } } },
            },
          },
        },
      },
    },
  });
  if (!tester) return { status: "unknownTester" };
  if (!isActor(tester, actor)) return { status: "notYou" };

  const { campaign } = tester;
  const decision = nextNowDecision<NextNowMicroTest>(
    {
      tester,
      campaign,
      microTests: campaign.microTests.map(({ _count, ...mt }) => ({
        ...mt,
        questionCount: _count.questions,
      })),
      assignments: tester.assignments,
    },
    now,
  );
  return {
    status: "decided",
    decision,
    testerStatus: tester.status,
    campaignName: campaign.name,
    ownerName: campaign.owner.name,
  };
}
