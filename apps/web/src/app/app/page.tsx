import { redirect } from "next/navigation";

/** L'espace porteur s'ouvre sur la liste des campagnes. */
export default function OwnerHomePage() {
  redirect("/app/campaigns");
}
