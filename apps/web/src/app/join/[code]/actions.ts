"use server";

import { JOIN_SESSION_COOKIE, openJoinSession } from "@microbeta/core";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { discordApi, joinSecret } from "@/server/discord-oauth";
import { emailSignupEnabled, signUpByEmail } from "@/server/email-signup";
import { acceptInvitation } from "@/server/invitation";
import { jobSender } from "@/server/jobs";
import { joinPagePath } from "@/server/join-urls";
import type { ConsentFormState, EmailSignupFormState } from "./form-state";

/*
 * Accepter ou refuser l'invitation. Le testeur est identifié par la session d'invitation (cookie
 * chiffré posé au retour de Discord), jamais par ce que le navigateur envoie. Sans Discord, il donne
 * une adresse email (`signUpByEmailAction`), que le mail de confirmation vérifie.
 */

async function readSession() {
  const store = await cookies();
  return openJoinSession(store.get(JOIN_SESSION_COOKIE)?.value, joinSecret());
}

/** La session ne sert qu'une fois : le jeton Discord n'est plus utile après. */
async function forgetSession() {
  (await cookies()).delete({ name: JOIN_SESSION_COOKIE, path: "/join" });
}

/**
 * Inscrit le testeur puis redirige vers l'issue (`?etat=`). Seule exception : un email invalide
 * renvoie l'erreur sans toucher à la session, pour que le testeur corrige et revalide.
 */
export async function acceptInvitationAction(
  inviteCode: string,
  _previous: ConsentFormState,
  formData: FormData,
): Promise<ConsentFormState> {
  const session = await readSession();
  if (!session) {
    await forgetSession();
    redirect(joinPagePath(inviteCode, "expired"));
  }
  const email = formData.get("email");
  const outcome = await acceptInvitation({
    inviteCode,
    session,
    discord: discordApi(),
    jobs: await jobSender(),
    email,
  });
  if (outcome.status === "invalidEmail") {
    return {
      status: "invalidEmail",
      error: outcome.error,
      email: typeof email === "string" ? email : "",
    };
  }
  await forgetSession();
  redirect(joinPagePath(inviteCode, outcome.status));
}

/** Refuser : rien n'est enregistré, la session est oubliée. */
export async function refuseInvitationAction(inviteCode: string) {
  await forgetSession();
  redirect(joinPagePath(inviteCode, "refused"));
}

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value : "");

/**
 * « Continuer par email » (#107) : inscrit l'adresse, puis redirige vers l'issue. L'adresse ne passe
 * jamais dans l'URL. Un champ invalide renvoie les erreurs, sans rien faire.
 */
export async function signUpByEmailAction(
  inviteCode: string,
  _previous: EmailSignupFormState,
  formData: FormData,
): Promise<EmailSignupFormState> {
  if (!emailSignupEnabled()) redirect(joinPagePath(inviteCode));
  const name = text(formData.get("name"));
  const email = text(formData.get("email"));
  const outcome = await signUpByEmail({ inviteCode, name, email, jobs: await jobSender() });
  if (outcome.status === "invalid") return { errors: outcome.errors, name, email };
  redirect(joinPagePath(inviteCode, outcome.status));
}
