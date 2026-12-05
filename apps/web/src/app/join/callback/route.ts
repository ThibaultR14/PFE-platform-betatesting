import {
  JOIN_SESSION_COOKIE,
  JOIN_SESSION_TTL_MINUTES,
  JOIN_STATE_COOKIE,
  isInviteCode,
  sealJoinSession,
} from "@microbeta/core";
import { NextResponse, type NextRequest } from "next/server";
import { DiscordApiError, discordApi, joinSecret } from "@/server/discord-oauth";
import { joinCallbackUrl, joinPagePath } from "@/server/join-urls";

/**
 * Retour de Discord : vérifie le `state`, échange le code contre un jeton, lit l'utilisateur,
 * puis pose la session d'invitation (cookie chiffré, 15 min) et revient sur la page de la campagne.
 * Rien n'est écrit en base à cette étape.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const [expectedState, inviteCode] = (request.cookies.get(JOIN_STATE_COOKIE)?.value ?? "").split(
    ":",
  );
  if (!expectedState || !inviteCode || !isInviteCode(inviteCode)) {
    return NextResponse.redirect(new URL("/", url.origin));
  }
  const back = (outcome?: string) => {
    const response = NextResponse.redirect(new URL(joinPagePath(inviteCode, outcome), url.origin));
    response.cookies.delete({ name: JOIN_STATE_COOKIE, path: "/join" });
    return response;
  };

  const code = url.searchParams.get("code");
  if (url.searchParams.get("state") !== expectedState || !code) {
    // Refus sur l'écran Discord (`error=access_denied`) ou lien trafiqué.
    return back("discordError");
  }

  const discord = discordApi();
  try {
    const accessToken = await discord.exchangeCode(code, joinCallbackUrl(url.origin));
    const user = await discord.getUser(accessToken);
    const sealed = await sealJoinSession(
      { discordUserId: user.id, displayName: user.displayName, accessToken, inviteCode },
      joinSecret(),
    );
    const response = back();
    response.cookies.set(JOIN_SESSION_COOKIE, sealed, {
      httpOnly: true,
      sameSite: "lax",
      secure: url.protocol === "https:",
      path: "/join",
      maxAge: JOIN_SESSION_TTL_MINUTES * 60,
    });
    return response;
  } catch (error) {
    if (error instanceof DiscordApiError) {
      console.error(`[join] OAuth Discord : ${error.message}`);
      return back("discordError");
    }
    throw error;
  }
}
