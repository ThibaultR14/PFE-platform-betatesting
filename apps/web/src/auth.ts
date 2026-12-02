import { ownerFromDiscordProfile } from "@microbeta/core";
import NextAuth from "next-auth";
import Discord from "next-auth/providers/discord";
import { authConfig } from "./auth.config";
import { upsertOwner } from "./server/owner";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Discord({
      authorization: { params: { scope: "identify email" } },
      // Appelé une fois par connexion : crée ou met à jour le porteur, et renvoie notre id.
      async profile(profile) {
        const owner = await upsertOwner(ownerFromDiscordProfile(profile));
        return { id: owner.id, name: owner.name, email: owner.email, image: owner.avatarUrl };
      },
    }),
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
