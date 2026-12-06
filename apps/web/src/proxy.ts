import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Contrôle optimiste : sans cookie de session valide, `/app/...` et `/admin` redirigent vers la connexion.
 * Il ne lit pas la BDD. La vraie vérification est faite par `requireOwner()` / `requireAdmin()` (src/server/session.ts).
 */
export default auth((request) => {
  if (!request.auth?.user?.id) {
    const url = new URL("/connexion", request.nextUrl.origin);
    url.searchParams.set("callbackUrl", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
});

export const config = {
  matcher: ["/app", "/app/:path*", "/admin", "/admin/:path*"],
};
