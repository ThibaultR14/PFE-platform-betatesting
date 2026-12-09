"use server";

import { revalidatePath } from "next/cache";
import { jobSender } from "@/server/jobs";
import { remindTesterNow, type RemindOutcome } from "@/server/reminders";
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

/**
 * « Relancer maintenant » (#26) : la relance suivante du micro-test en cours part tout de suite.
 * Revérifie le porteur connecté ; `failed` si la tâche n'a pas pu être placée (base indisponible).
 */
export async function remindTesterAction(
  campaignId: string,
  testerId: unknown,
): Promise<RemindOutcome | { status: "failed" }> {
  const owner = await requireOwner();
  if (typeof testerId !== "string") return { status: "notFound" };
  try {
    const outcome = await remindTesterNow(owner.id, testerId, await jobSender());
    revalidatePath(`/app/campaigns/${campaignId}`, "layout");
    return outcome;
  } catch (error) {
    console.error("[dashboard] relance non envoyée", error);
    return { status: "failed" };
  }
}
