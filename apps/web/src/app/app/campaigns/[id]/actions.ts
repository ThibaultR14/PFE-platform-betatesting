"use server";

import { isCampaignAction, RHYTHM_FIELDS, parseRhythmInput } from "@microbeta/core";
import { revalidatePath } from "next/cache";
import {
  changeCampaignStatus,
  updateRhythm,
  type StatusChangeOutcome,
} from "@/server/campaign-status";
import { requireOwner } from "@/server/session";
import type { RhythmFormState } from "./settings/form-state";

/*
 * Actions communes à toute la campagne (en-tête et onglet Réglages). Les arguments viennent du
 * navigateur : chaque action revérifie le porteur connecté et l'action demandée.
 */

const campaignPath = (campaignId: string) => `/app/campaigns/${campaignId}`;

/** Lancer, mettre en pause, reprendre ou terminer. */
export async function changeStatusAction(
  campaignId: string,
  action: unknown,
): Promise<StatusChangeOutcome> {
  const owner = await requireOwner();
  if (!isCampaignAction(action)) return { status: "notFound" };
  const outcome = await changeCampaignStatus(owner.id, campaignId, action);
  revalidatePath(campaignPath(campaignId), "layout");
  revalidatePath("/app/campaigns");
  return outcome;
}

/** Enregistre le rythme et les relances. */
export async function saveRhythmAction(
  campaignId: string,
  _previous: RhythmFormState,
  formData: FormData,
): Promise<RhythmFormState> {
  const owner = await requireOwner();
  const raw = Object.fromEntries(RHYTHM_FIELDS.map((field) => [field, formData.get(field)]));
  const values = Object.fromEntries(
    RHYTHM_FIELDS.map((field) => {
      const value = raw[field];
      return [field, typeof value === "string" ? value : ""];
    }),
  ) as Extract<RhythmFormState, { status: "invalid" }>["values"];
  const parsed = parseRhythmInput(raw);
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors, values };

  const outcome = await updateRhythm(owner.id, campaignId, parsed.value);
  revalidatePath(campaignPath(campaignId), "layout");
  return outcome === "saved" ? { status: "saved", at: Date.now() } : { status: outcome };
}
