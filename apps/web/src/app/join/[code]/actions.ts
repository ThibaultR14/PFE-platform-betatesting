"use server";

import { JOIN_SESSION_COOKIE, openJoinSession } from "@microbeta/core";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { discordApi, joinSecret } from "@/server/discord-oauth";
import { acceptInvitation } from "@/server/invitation";
import { jobSender } from "@/server/jobs";
import { joinPagePath } from "@/server/join-urls";

/*
 * Accepter ou refuser l'invitation. Le testeur est identifié par la session d'invitation (cookie
 * chiffré posé au retour de Discord), jamais par ce que le navigateur envoie.
 */

async function takeSession() {
  const store = await cookies();
  const session = await openJoinSession(store.get(JOIN_SESSION_COOKIE)?.value, joinSecret());
  // La session ne sert qu'une fois : le jeton Discord n'est plus utile après.
  store.delete({ name: JOIN_SESSION_COOKIE, path: "/join" });
  return session;
}

export async function acceptInvitationAction(inviteCode: string) {
  const session = await takeSession();
  if (!session) redirect(joinPagePath(inviteCode, "expired"));
  const outcome = await acceptInvitation({
    inviteCode,
    session,
    discord: discordApi(),
    jobs: await jobSender(),
  });
  redirect(joinPagePath(inviteCode, outcome.status));
}

/** Refuser : rien n'est enregistré, la session est oubliée. */
export async function refuseInvitationAction(inviteCode: string) {
  await takeSession();
  redirect(joinPagePath(inviteCode, "refused"));
}
