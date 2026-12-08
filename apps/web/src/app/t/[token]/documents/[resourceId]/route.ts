import { fileResponse, testerResourceFile } from "@/server/resources";
import { testerLinkSecret } from "@/server/tester-page";

/** Un fichier joint au micro-test, pour le testeur du lien signé (#83). Sinon 404, sans détail. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; resourceId: string }> },
) {
  const { token, resourceId } = await params;
  return fileResponse(
    await testerResourceFile(decodeURIComponent(token), testerLinkSecret(), resourceId),
  );
}
