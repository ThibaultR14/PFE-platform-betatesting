import { ownerFromDiscordProfile } from "@microbeta/core";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Discord from "next-auth/providers/discord";
import { authConfig } from "./auth.config";
import { devLoginEnabled } from "./server/dev-login";
import { findOwner, upsertOwner } from "./server/owner";

/** Connexion sous l'identité d'un porteur de la BDD locale, sans Discord. Voir server/dev-login.ts. */
const devLogin = Credentials({
  id: "dev",
  name: "dev",
  credentials: { ownerId: {} },
  async authorize(credentials) {
    if (!devLoginEnabled()) return null;
    const ownerId = typeof credentials.ownerId === "string" ? credentials.ownerId : "";
    const owner = ownerId ? await findOwner(ownerId) : null;
    return owner
      ? { id: owner.id, name: owner.name, email: owner.email, image: owner.avatarUrl }
      : null;
  },
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Discord({
      // Discord renvoie désormais `iss=https://discord.com` au retour (RFC 9207). Sans émetteur
      // déclaré, Auth.js attend « https://authjs.dev » et refuse la connexion (CallbackRouteError).
      issuer: "https://discord.com",
      authorization: { params: { scope: "identify email" } },
      // Appelé une fois par connexion : crée ou met à jour le porteur, et renvoie notre id.
      async profile(profile) {
        const owner = await upsertOwner(ownerFromDiscordProfile(profile));
        return { id: owner.id, name: owner.name, email: owner.email, image: owner.avatarUrl };
      },
    }),
    ...(devLoginEnabled() ? [devLogin] : []),
  ],
  callbacks: {
    ...authConfig.callbacks,
    jwt({ token, user }) {
      // `user` n'est présent qu'à la connexion.
      if (user?.id) {
        token.sub = user.id;
      }
      return token;
    },
  },
});
