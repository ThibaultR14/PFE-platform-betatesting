import { redirect } from "next/navigation";

/** La page campagne s'ouvre sur l'onglet Corpus (le tableau de bord arrivera avec W9). */
export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/app/campaigns/${id}/corpus`);
}
