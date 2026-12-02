import type { OwnerFields } from "@microbeta/core";
import { getPrisma, type Plan } from "@microbeta/db";

/** Ce que les pages porteur savent du porteur connecté. */
export interface Owner {
  id: string;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  plan: Plan;
}

const ownerSelect = { id: true, name: true, email: true, avatarUrl: true, plan: true } as const;

/**
 * Crée le porteur à sa première connexion, ou met à jour son nom, son email et son avatar.
 * Clé : `discordId` (unique), donc deux connexions simultanées ne créent pas de doublon.
 */
export async function upsertOwner(fields: OwnerFields): Promise<Owner> {
  const { discordId, ...profile } = fields;
  return getPrisma().user.upsert({
    where: { discordId },
    create: fields,
    update: profile,
    select: ownerSelect,
  });
}

/** Le porteur, ou `null` s'il n'existe plus (session d'un compte supprimé). */
export async function findOwner(id: string): Promise<Owner | null> {
  return getPrisma().user.findUnique({ where: { id }, select: ownerSelect });
}
