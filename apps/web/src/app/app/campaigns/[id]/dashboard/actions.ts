"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/server/session";
import { deleteOwnerTester, type TesterDeletionOutcome } from "@/server/tester-deletion";

/** Supprime les données d'un testeur de la campagne (RGPD). Revérifie le porteur connecté. */
export async function deleteTesterAction(
  campaignId: string,
  testerId: unknown,
): Promise<TesterDeletionOutcome> {
  const owner = await requireOwner();
  if (typeof testerId !== "string") return "notFound";
  const outcome = await deleteOwnerTester(owner.id, testerId);
  revalidatePath(`/app/campaigns/${campaignId}`, "layout");
  revalidatePath("/app/inbox");
  return outcome;
}
