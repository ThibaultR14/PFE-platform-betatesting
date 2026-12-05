import { exportCampaignAnswers } from "@/server/export";
import { requireOwner } from "@/server/session";

/** Téléchargement du CSV des réponses (bouton « Exporter en CSV » de l'onglet Réponses). */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireOwner();
  const result = await exportCampaignAnswers(owner.id, id);
  if (!result) return new Response(null, { status: 404 });

  return new Response(result.csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${result.fileName}"; filename*=UTF-8''${encodeURIComponent(result.fileName)}`,
      // Données personnelles : jamais en cache partagé.
      "Cache-Control": "private, no-store",
    },
  });
}
