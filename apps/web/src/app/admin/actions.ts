"use server";

import { parseTesterIdentifier } from "@microbeta/core";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/session";
import { deleteTesterRecords } from "@/server/tester-deletion";

/**
 * Supprime toutes les participations d'un testeur (RGPD), retrouvé par son id Discord ou son email.
 * Renvoie leur nombre.
 */
export async function eraseTesterAction(query: unknown): Promise<number> {
  await requireAdmin();
  const identifier = parseTesterIdentifier(query);
  if (!identifier) return 0;
  const count = await deleteTesterRecords(identifier);
  revalidatePath("/admin");
  revalidatePath("/app", "layout");
  return count;
}
