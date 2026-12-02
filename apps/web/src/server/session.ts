import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "../auth";
import { findOwner, type Owner } from "./owner";

/**
 * Le porteur connecté, relu en BDD, ou `null`. Mis en cache le temps d'un rendu.
 * Toute page ou action porteur passe par ici (ou par `requireOwner`), jamais par le seul cookie.
 */
export const getOwner = cache(async (): Promise<Owner | null> => {
  const session = await auth();
  const id = session?.user?.id;
  return id ? findOwner(id) : null;
});

/** Le porteur connecté, sinon redirection vers la page de connexion. */
export async function requireOwner(): Promise<Owner> {
  const owner = await getOwner();
  if (!owner) {
    redirect("/connexion");
  }
  return owner;
}
