import { mayAskOwner, parseTesterQuestion, type TesterQuestionError } from "@microbeta/core";
import type { PrismaClient, TesterStatus } from "@microbeta/db";

export interface AskRequest {
  testerId: string;
  /** Le compte Discord qui a envoyé la fenêtre : il doit être celui du testeur. */
  discordUserId: string;
  /** Le texte saisi, pas encore validé. */
  body: string;
}

/**
 * Ce qu'a donné la question :
 * - `asked` : `TesterQuestion` `OPEN` créée, visible dans la boîte de réception du porteur ;
 * - `invalid` : texte vide ou trop long ;
 * - `notAllowed` : le testeur ne peut pas poser de question (désinscrit, pas d'accord) ;
 * - `unknownTester` : le testeur n'existe plus (supprimé) ;
 * - `notYou` : la fenêtre a été ouverte depuis le panneau d'un autre compte Discord.
 */
export type AskResult =
  | { status: "asked"; body: string; campaignName: string; ownerName: string }
  | { status: "invalid"; error: TesterQuestionError }
  | { status: "notAllowed"; testerStatus: TesterStatus; campaignName: string }
  | { status: "unknownTester" }
  | { status: "notYou" };

/** Enregistre la question d'un testeur pour le porteur de sa campagne. */
export async function askOwner(
  prisma: PrismaClient,
  { testerId, discordUserId, body }: AskRequest,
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
  if (tester.discordUserId !== discordUserId) return { status: "notYou" };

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
