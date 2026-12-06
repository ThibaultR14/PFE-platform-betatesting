"use server";

import { parseDiscordUserId } from "@microbeta/core";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/session";
import { deleteTesterRecords } from "@/server/tester-deletion";

/** Supprime toutes les participations d'un compte Discord (RGPD). Renvoie leur nombre. */
export async function eraseTesterAction(discordUserId: unknown): Promise<number> {
  await requireAdmin();
  const id = parseDiscordUserId(discordUserId);
  if (!id) return 0;
  const count = await deleteTesterRecords(id);
  revalidatePath("/admin");
  revalidatePath("/app", "layout");
  return count;
}
