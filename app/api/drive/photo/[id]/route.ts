import { mediaMime } from "@/lib/media";
import {
  adminClient,
  ApiError,
  errorResponse,
  getGoogleToken,
  loadPhoto,
  readPhoto,
} from "@/lib/drive-server";
export const dynamic = "force-dynamic";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { photo, couple } = await loadPhoto(req, id);
    const m = await adminClient()
      .from("drive_files")
      .select("drive_id")
      .eq("photo_id", photo.id)
      .eq("couple_id", couple)
      .maybeSingle();
    if (m.error || !m.data)
      throw new ApiError(404, "Private Drive photo not found.");
    const r = await readPhoto(await getGoogleToken(), m.data.drive_id);
    return new Response(r.body, {
      headers: {
        "Content-Type": mediaMime(r.headers.get("content-type")?.split(";")[0]),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
