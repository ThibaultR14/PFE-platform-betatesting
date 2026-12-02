"use server";

import { MICROTEST_FIELDS, parseMicroTestInput } from "@microbeta/core";
import { revalidatePath } from "next/cache";
import {
  addMicroTest,
  removeMicroTest,
  reorderMicroTests,
  updateMicroTest,
} from "@/server/microtests";
import { requireOwner } from "@/server/session";
import type { MicroTestFormState } from "./form-state";

/*
 * Actions de l'onglet Corpus. Les arguments viennent du navigateur : chaque action revérifie
 * le porteur connecté, et les fonctions de server/microtests filtrent sur son id.
 */

const corpusPath = (campaignId: string) => `/app/campaigns/${campaignId}/corpus`;

/** Ajoute (`microTestId` null) ou modifie un micro-test. */
export async function saveMicroTestAction(
  campaignId: string,
  microTestId: string | null,
  _previous: MicroTestFormState,
  formData: FormData,
): Promise<MicroTestFormState> {
  const owner = await requireOwner();
  const raw = Object.fromEntries(MICROTEST_FIELDS.map((field) => [field, formData.get(field)]));
  const parsed = parseMicroTestInput(raw);
  if (!parsed.ok) {
    const values = Object.fromEntries(
      MICROTEST_FIELDS.map((field) => {
        const value = raw[field];
        return [field, typeof value === "string" ? value : ""];
      }),
    ) as Extract<MicroTestFormState, { status: "invalid" }>["values"];
    return { status: "invalid", errors: parsed.errors, values };
  }

  const saved =
    microTestId === null
      ? (await addMicroTest(owner.id, campaignId, parsed.value)) !== null
      : await updateMicroTest(owner.id, microTestId, parsed.value);
  revalidatePath(corpusPath(campaignId));
  return saved ? { status: "saved", at: Date.now() } : { status: "notFound" };
}

/** Supprime ou archive un micro-test. `notFound` s'il n'existe plus (ou n'est pas au porteur). */
export async function removeMicroTestAction(
  campaignId: string,
  microTestId: string,
): Promise<"delete" | "archive" | "notFound"> {
  const owner = await requireOwner();
  const mode = await removeMicroTest(owner.id, microTestId);
  revalidatePath(corpusPath(campaignId));
  return mode ?? "notFound";
}

/** Enregistre le nouvel ordre. `false` si le corpus a changé entre-temps. */
export async function reorderMicroTestsAction(campaignId: string, orderedIds: string[]) {
  const owner = await requireOwner();
  const ids = Array.isArray(orderedIds) ? orderedIds.filter((id) => typeof id === "string") : [];
  const ok = await reorderMicroTests(owner.id, campaignId, ids);
  revalidatePath(corpusPath(campaignId));
  return ok;
}
