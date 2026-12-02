"use server";

import { CAMPAIGN_FIELDS, parseCampaignInput } from "@microbeta/core";
import { redirect } from "next/navigation";
import { createCampaign } from "@/server/campaigns";
import { requireOwner } from "@/server/session";
import type { CampaignFormState } from "./form-state";

/** Crée la campagne en brouillon pour le porteur connecté, puis revient à la liste. */
export async function createCampaignAction(
  _previous: CampaignFormState | null,
  formData: FormData,
): Promise<CampaignFormState> {
  const owner = await requireOwner();
  const raw = Object.fromEntries(CAMPAIGN_FIELDS.map((field) => [field, formData.get(field)]));
  const parsed = parseCampaignInput(raw, new Date());

  if (!parsed.ok) {
    const values = Object.fromEntries(
      CAMPAIGN_FIELDS.map((field) => {
        const value = raw[field];
        return [field, typeof value === "string" ? value : ""];
      }),
    ) as CampaignFormState["values"];
    return { errors: parsed.errors, values };
  }

  await createCampaign(owner.id, parsed.value);
  redirect("/app/campaigns");
}
