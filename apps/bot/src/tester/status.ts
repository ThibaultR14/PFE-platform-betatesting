import {
  OPEN_ASSIGNMENT_STATUSES,
  testerActionOutcome,
  testerTransition,
  type TesterAction,
} from "@microbeta/core";
import type { PrismaClient, TesterStatus } from "@microbeta/db";

/**
 * Résultat d'une pause, d'une reprise ou d'un stop demandé par le testeur :
 * - `changed` : le statut vient de changer ;
 * - `unchanged` : il était déjà dans le statut visé (double clic, ancien panneau…) ;
 * - `notAllowed` : l'action n'a pas de sens dans son statut (pause d'un testeur inactif…) ;
 * - `notYou` : la personne qui clique n'est pas ce testeur ;
 * - `unknownTester` : le testeur n'existe plus (données supprimées).
 * `testerStatus` est le statut après l'opération.
 */
export type ChangeStatusResult =
  | {
      status: "changed" | "unchanged" | "notAllowed";
      testerStatus: TesterStatus;
      campaignName: string;
      ownerName: string;
    }
  | { status: "notYou" }
  | { status: "unknownTester" };

/**
 * Pause, reprise ou stop, demandé depuis Discord par le testeur lui-même.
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
  discordUserId: string,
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
  if (tester.discordUserId !== discordUserId) return { status: "notYou" };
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
