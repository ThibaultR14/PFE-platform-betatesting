"use server";

import { parseQuestionInput } from "@microbeta/core";
import { bankQuestion } from "@microbeta/i18n";
import { revalidatePath } from "next/cache";
import { addQuestion, removeQuestion, reorderQuestions, updateQuestion } from "@/server/questions";
import { requireOwner } from "@/server/session";
import type { QuestionFormState } from "./form-state";

/*
 * Actions de la page d'un micro-test. Les arguments viennent du navigateur : chaque action
 * revérifie le porteur, et les fonctions de server/questions filtrent sur son id.
 */

function refresh(campaignId: string, microTestId: string) {
  revalidatePath(`/app/campaigns/${campaignId}/corpus/${microTestId}`);
  // Le corpus affiche le nombre de questions de chaque micro-test.
  revalidatePath(`/app/campaigns/${campaignId}/corpus`);
}

/** Ajoute (`questionId` null) ou modifie une question. */
export async function saveQuestionAction(
  campaignId: string,
  microTestId: string,
  questionId: string | null,
  _previous: QuestionFormState,
  formData: FormData,
): Promise<QuestionFormState> {
  const owner = await requireOwner();
  const raw = {
    type: formData.get("type"),
    prompt: formData.get("prompt"),
    options: formData.getAll("options"),
    required: formData.get("required"),
  };
  const parsed = parseQuestionInput(raw);
  if (!parsed.ok) {
    return {
      status: "invalid",
      errors: parsed.errors,
      values: {
        type: typeof raw.type === "string" ? raw.type : "",
        prompt: typeof raw.prompt === "string" ? raw.prompt : "",
        options: raw.options.filter((o): o is string => typeof o === "string"),
        required: raw.required === "on",
      },
    };
  }

  if (questionId === null) {
    const created = await addQuestion(owner.id, microTestId, parsed.value);
    refresh(campaignId, microTestId);
    return created ? { status: "saved", at: Date.now() } : { status: "notFound" };
  }
  const result = await updateQuestion(owner.id, questionId, parsed.value);
  refresh(campaignId, microTestId);
  return result === "saved" ? { status: "saved", at: Date.now() } : { status: result };
}

/** Copie une question de la banque à la fin du micro-test. */
export async function insertBankQuestionAction(
  campaignId: string,
  microTestId: string,
  bankId: string,
): Promise<"inserted" | "notFound"> {
  const owner = await requireOwner();
  const template = bankQuestion(bankId);
  if (!template) return "notFound";
  const parsed = parseQuestionInput({ ...template, options: [...(template.options ?? [])] });
  if (!parsed.ok) return "notFound";
  const created = await addQuestion(owner.id, microTestId, parsed.value);
  refresh(campaignId, microTestId);
  return created ? "inserted" : "notFound";
}

/** Supprime ou archive une question. */
export async function removeQuestionAction(
  campaignId: string,
  microTestId: string,
  questionId: string,
): Promise<"delete" | "archive" | "notFound"> {
  const owner = await requireOwner();
  const mode = await removeQuestion(owner.id, questionId);
  refresh(campaignId, microTestId);
  return mode ?? "notFound";
}

/** Enregistre le nouvel ordre des questions. `false` si elles ont changé entre-temps. */
export async function reorderQuestionsAction(
  campaignId: string,
  microTestId: string,
  orderedIds: string[],
) {
  const owner = await requireOwner();
  const ids = Array.isArray(orderedIds) ? orderedIds.filter((id) => typeof id === "string") : [];
  const ok = await reorderQuestions(owner.id, microTestId, ids);
  refresh(campaignId, microTestId);
  return ok;
}
