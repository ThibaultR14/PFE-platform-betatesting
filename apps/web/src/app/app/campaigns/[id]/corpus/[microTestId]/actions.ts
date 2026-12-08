"use server";

import {
  parseQuestionInput,
  parseResourceFile,
  parseResourceLink,
  RESOURCE_LIMITS,
} from "@microbeta/core";
import { bankQuestion } from "@microbeta/i18n";
import { revalidatePath } from "next/cache";
import { addQuestion, removeQuestion, reorderQuestions, updateQuestion } from "@/server/questions";
import {
  addFileResource,
  addLinkResource,
  removeResource,
  reorderResources,
  type AddResourceResult,
} from "@/server/resources";
import { requireOwner } from "@/server/session";
import type { QuestionFormState } from "./form-state";
import type { ResourceFormState } from "./resource-state";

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

const field = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
};

function added(
  result: AddResourceResult,
  values: { label: string; url: string },
): ResourceFormState {
  if (result.status === "added") return { status: "added", at: Date.now() };
  if (result.status === "tooMany") return { status: "invalid", error: "tooMany", values };
  return { status: "notFound" };
}

/** Ajoute un lien aux documents du micro-test (#83). */
export async function addLinkResourceAction(
  campaignId: string,
  microTestId: string,
  _previous: ResourceFormState,
  formData: FormData,
): Promise<ResourceFormState> {
  const owner = await requireOwner();
  const values = { label: field(formData, "label"), url: field(formData, "url") };
  const parsed = parseResourceLink(values);
  if (!parsed.ok) return { status: "invalid", error: parsed.error, values };
  const result = await addLinkResource(owner.id, microTestId, parsed.value);
  refresh(campaignId, microTestId);
  return added(result, values);
}

/** Joint un fichier au micro-test (#83) : type vérifié sur le contenu, taille limitée. */
export async function addFileResourceAction(
  campaignId: string,
  microTestId: string,
  _previous: ResourceFormState,
  formData: FormData,
): Promise<ResourceFormState> {
  const owner = await requireOwner();
  const values = { label: field(formData, "label"), url: "" };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { status: "invalid", error: "fileRequired", values };
  }
  // Refusé avant de lire le contenu.
  if (file.size > RESOURCE_LIMITS.fileBytesMax) {
    return { status: "invalid", error: "fileTooLarge", values };
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const parsed = parseResourceFile({ label: values.label, fileName: file.name, bytes });
  if (!parsed.ok) return { status: "invalid", error: parsed.error, values };
  const result = await addFileResource(owner.id, microTestId, parsed.value, bytes);
  refresh(campaignId, microTestId);
  return added(result, values);
}

/** Retire un document. `false` s'il n'existe plus. */
export async function removeResourceAction(
  campaignId: string,
  microTestId: string,
  resourceId: string,
): Promise<boolean> {
  const owner = await requireOwner();
  const ok = await removeResource(owner.id, resourceId);
  refresh(campaignId, microTestId);
  return ok;
}

/** Enregistre le nouvel ordre des documents. `false` s'ils ont changé entre-temps. */
export async function reorderResourcesAction(
  campaignId: string,
  microTestId: string,
  orderedIds: string[],
): Promise<boolean> {
  const owner = await requireOwner();
  const ids = Array.isArray(orderedIds) ? orderedIds.filter((id) => typeof id === "string") : [];
  const ok = await reorderResources(owner.id, microTestId, ids);
  refresh(campaignId, microTestId);
  return ok;
}
