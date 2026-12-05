"use server";

import { parseReplyInput, type ReplyInputError } from "@microbeta/core";
import { revalidatePath } from "next/cache";
import { replyToQuestion } from "@/server/inbox";
import { jobSender } from "@/server/jobs";
import { requireOwner } from "@/server/session";

export type ReplyFormState =
  | null
  | { status: "sent"; at: number }
  | {
      status: "error";
      error: ReplyInputError | "alreadyAnswered" | "notFound" | "failed";
      value: string;
    };

/** Répond à une question de testeur ; le bot la lui renvoie (tâche `reply`). */
export async function replyAction(
  questionId: string,
  _previous: ReplyFormState,
  formData: FormData,
): Promise<ReplyFormState> {
  const owner = await requireOwner();
  const raw = formData.get("reply");
  const value = typeof raw === "string" ? raw : "";
  const parsed = parseReplyInput(raw);
  if (!parsed.ok) return { status: "error", error: parsed.error, value };

  try {
    const outcome = await replyToQuestion(owner.id, questionId, parsed.value, await jobSender());
    revalidatePath("/app", "layout");
    if (outcome === "replied") return { status: "sent", at: Date.now() };
    return { status: "error", error: outcome, value };
  } catch (error) {
    console.error("[inbox] réponse non envoyée", error);
    return { status: "error", error: "failed", value };
  }
}
