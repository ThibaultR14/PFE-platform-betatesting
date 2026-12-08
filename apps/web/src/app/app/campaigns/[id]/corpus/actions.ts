"use server";

import type { AiGenerationErrorCode, DraftMicroTest } from "@microbeta/ai";
import {
  MICROTEST_FIELDS,
  parseGenerationGuidance,
  parseMicroTestDraft,
  parseMicroTestInput,
  type GuidanceError,
  type MicroTestDraftErrors,
  type RawMicroTestDraft,
  type GuidanceField,
  type GuidanceInput,
} from "@microbeta/core";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createMicroTestWithQuestions,
  removeMicroTest,
  reorderMicroTests,
  updateMicroTest,
} from "@/server/microtests";
import {
  generateCampaignCorpus,
  generateMicroTestDraft,
  importCampaignCorpus,
  type GenerationOutcome,
} from "@/server/generation";
import { extractImportText } from "@/server/import-file";
import { requireOwner } from "@/server/session";
import { applySplit, proposeSplit, type ApplyOutcome, type ProposeOutcome } from "@/server/split";
import type { MicroTestFormState } from "./form-state";

/*
 * Actions de l'onglet Corpus. Les arguments viennent du navigateur : chaque action revérifie
 * le porteur connecté, et les fonctions de server/microtests filtrent sur son id.
 */

const corpusPath = (campaignId: string) => `/app/campaigns/${campaignId}/corpus`;

/** Modifie un micro-test (titre, consignes, durée). La création passe par `createMicroTestAction`. */
export async function saveMicroTestAction(
  campaignId: string,
  microTestId: string,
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

  const saved = await updateMicroTest(owner.id, microTestId, parsed.value);
  revalidatePath(corpusPath(campaignId));
  revalidatePath(`${corpusPath(campaignId)}/${microTestId}`);
  return saved ? { status: "saved", at: Date.now() } : { status: "notFound" };
}

export type CreateMicroTestResult =
  { status: "invalid"; errors: MicroTestDraftErrors } | { status: "notFound" };

/**
 * Crée un micro-test et ses questions depuis la page de création (#82). Le brouillon vient du
 * navigateur : tout est revalidé ici. En cas de succès, redirige vers le corpus.
 */
export async function createMicroTestAction(
  campaignId: string,
  draft: RawMicroTestDraft,
): Promise<CreateMicroTestResult> {
  const owner = await requireOwner();
  const parsed = parseMicroTestDraft(typeof draft === "object" && draft !== null ? draft : {});
  if (!parsed.ok) return { status: "invalid", errors: parsed.errors };
  const created = await createMicroTestWithQuestions(owner.id, campaignId, parsed.value);
  if (!created) return { status: "notFound" };
  revalidatePath(corpusPath(campaignId));
  redirect(corpusPath(campaignId));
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

/**
 * Génère un brouillon de corpus avec l'IA (campagne au corpus vide). Peut durer une minute :
 * voir `maxDuration` sur la page Corpus.
 */
export async function generateCorpusAction(
  campaignId: string,
  guidanceInput: GuidanceInput,
  /** `replace` : régénère un corpus existant (#86) ; sinon, seulement sur un corpus vide. */
  mode: "empty" | "replace" = "empty",
): Promise<
  | {
      status: "generated";
      microTestCount: number;
      replaced: { deleted: number; archived: number };
    }
  | { status: "invalid"; errors: Partial<Record<GuidanceField, GuidanceError>> }
  | { status: "error"; reason: AiGenerationErrorCode | "notEmpty" | "notFound" | "quotaReached" }
> {
  const owner = await requireOwner();
  // Réglages venus du navigateur : revalidés ici (bornes, types connus).
  const guidance = parseGenerationGuidance(guidanceInput);
  if (!guidance.ok) return { status: "invalid", errors: guidance.errors };
  const outcome: GenerationOutcome = await generateCampaignCorpus(
    owner.id,
    campaignId,
    undefined,
    guidance.value,
    mode === "replace" ? "replace" : "empty",
  );
  revalidatePath(corpusPath(campaignId));
  if (outcome.status === "generated") return outcome;
  return { status: "error", reason: outcome.status === "failed" ? outcome.code : outcome.status };
}

export type GenerateMicroTestResult =
  | { status: "generated"; draft: DraftMicroTest }
  | { status: "invalid"; errors: Partial<Record<GuidanceField, GuidanceError>> }
  | { status: "error"; reason: AiGenerationErrorCode | "notFound" | "quotaReached" };

/**
 * Génère un micro-test de plus (#86) pour remplir le brouillon de la page de création. Rien
 * n'est enregistré : le porteur relit puis crée le micro-test. Peut durer une minute.
 */
export async function generateMicroTestAction(
  campaignId: string,
  guidanceInput: GuidanceInput,
): Promise<GenerateMicroTestResult> {
  const owner = await requireOwner();
  const guidance = parseGenerationGuidance({ ...guidanceInput, microTestCount: "" });
  if (!guidance.ok) return { status: "invalid", errors: guidance.errors };
  const outcome = await generateMicroTestDraft(owner.id, campaignId, guidance.value);
  if (outcome.status === "generated") return outcome;
  return { status: "error", reason: outcome.status === "failed" ? outcome.code : outcome.status };
}

export type ImportCorpusResult =
  | { status: "imported"; microTestCount: number; truncated: boolean }
  | { status: "invalid"; errors: Partial<Record<GuidanceField, GuidanceError>> }
  | {
      status: "error";
      reason:
        | AiGenerationErrorCode
        | "notEmpty"
        | "notFound"
        | "quotaReached"
        | "noFile"
        | "unsupported"
        | "tooLarge"
        | "empty"
        | "unreadable";
    };

/**
 * Importe le plan de test du porteur (#76) : lit le fichier en mémoire (rien n'est stocké), puis
 * l'IA le range en micro-tests. Peut durer une minute.
 */
export async function importCorpusAction(
  campaignId: string,
  formData: FormData,
): Promise<ImportCorpusResult> {
  const owner = await requireOwner();
  const guidance = parseGenerationGuidance({
    notes: formData.get("notes"),
    minutes: formData.get("minutes"),
    questionTypes: formData.getAll("questionTypes"),
    tone: formData.get("tone"),
  });
  if (!guidance.ok) return { status: "invalid", errors: guidance.errors };

  const file = formData.get("file");
  // Aucun fichier choisi : le navigateur envoie un fichier vide sans nom.
  if (!(file instanceof File) || file.name === "") {
    return { status: "error", reason: "noFile" };
  }
  const extracted = await extractImportText(file);
  if (extracted.status !== "ok") return { status: "error", reason: extracted.status };

  const outcome = await importCampaignCorpus(
    owner.id,
    campaignId,
    { fileName: file.name, text: extracted.text },
    guidance.value,
  );
  revalidatePath(corpusPath(campaignId));
  if (outcome.status === "generated") {
    return {
      status: "imported",
      microTestCount: outcome.microTestCount,
      truncated: extracted.truncated,
    };
  }
  return { status: "error", reason: outcome.status === "failed" ? outcome.code : outcome.status };
}

export type ProposeSplitResult =
  | Extract<ProposeOutcome, { status: "proposed" }>
  | {
      status: "error";
      reason: AiGenerationErrorCode | "tooFewQuestions" | "notFound" | "quotaReached";
    };

/** Demande un découpage à l'IA (rien n'est enregistré). Peut durer une minute. */
export async function proposeSplitAction(campaignId: string): Promise<ProposeSplitResult> {
  const owner = await requireOwner();
  const outcome = await proposeSplit(owner.id, campaignId);
  if (outcome.status === "proposed") return outcome;
  return { status: "error", reason: outcome.status === "failed" ? outcome.code : outcome.status };
}

/** Applique un découpage proposé ; le serveur revérifie tout (voir `applySplit`). */
export async function applySplitAction(
  campaignId: string,
  proposal: unknown,
): Promise<ApplyOutcome> {
  const owner = await requireOwner();
  const outcome = await applySplit(owner.id, campaignId, proposal);
  revalidatePath(corpusPath(campaignId));
  return outcome;
}
