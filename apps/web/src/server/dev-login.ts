import "server-only";
import { getPrisma, type Plan } from "@microbeta/db";

/**
 * Connexion de développement : seulement sous `next dev`. Next remplace `NODE_ENV` au build,
 * donc un build de production (Vercel, CI) ne contient jamais le fournisseur `dev`.
 */
export function devLoginEnabled(): boolean {
  return process.env.NODE_ENV === "development";
}

export interface DevLoginOwner {
  id: string;
  name: string;
  plan: Plan;
}

/** Les porteurs de la BDD locale proposés à la connexion de dev (les plus récents d'abord). */
export async function devLoginOwners(): Promise<DevLoginOwner[]> {
  if (!devLoginEnabled()) return [];
  return getPrisma().user.findMany({
    select: { id: true, name: true, plan: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
}
