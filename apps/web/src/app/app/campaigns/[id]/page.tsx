import { redirect } from "next/navigation";

/** La page campagne s'ouvre sur le tableau de bord. */
export default async function CampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/app/campaigns/${id}/dashboard`);
}
