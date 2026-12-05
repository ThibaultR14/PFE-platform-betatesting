import { isInviteCode, JOIN_STATE_COOKIE } from "@microbeta/core";
import { NextResponse, type NextRequest } from "next/server";
import { discordApi } from "@/server/discord-oauth";
import { joinCallbackUrl } from "@/server/join-urls";

/**
 * Départ vers Discord (OAuth testeur, `identify guilds.join`). Le `state` aléatoire et le code
 * d'invitation sont gardés dans un cookie httpOnly, vérifié au retour (`/join/callback`).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!isInviteCode(code)) return new NextResponse(null, { status: 404 });

  const state = crypto.randomUUID();
  const response = NextResponse.redirect(
    discordApi().authorizeUrl(state, joinCallbackUrl(request.nextUrl.origin)),
  );
  response.cookies.set(JOIN_STATE_COOKIE, `${state}:${code}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    path: "/join",
    maxAge: 10 * 60,
  });
  return response;
}
