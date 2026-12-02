import type { NextAuthConfig } from "next-auth";

/**
 * Configuration Auth.js sans accès à la BDD, partagée par `auth.ts` et `proxy.ts`.
 * Sessions JWT (cookie chiffré avec AUTH_SECRET), sans adapter : voir docs/decisions.md.
 * `token.sub` contient l'id de notre `User` (pas l'id Discord).
 */
export const authConfig = {
  providers: [],
  session: { strategy: "jwt" },
  pages: { signIn: "/connexion", error: "/connexion" },
  callbacks: {
    session({ session, token }) {
      if (token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
