import { fileResponse, ownerResourceFile } from "@/server/resources";
import { requireOwner } from "@/server/session";

/** Un fichier joint à un micro-test, pour le porteur de la campagne (#83). */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; resourceId: string }> },
) {
  const { id, resourceId } = await params;
  const owner = await requireOwner();
  return fileResponse(await ownerResourceFile(owner.id, id, resourceId));
}
