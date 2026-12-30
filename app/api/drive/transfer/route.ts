import { videoExtension, videoLimit } from "@/lib/media";
import {
  adminClient,
  ApiError,
  errorResponse,
  getGoogleToken,
  loadPhoto,
  uploadToDrive,
} from "@/lib/drive-server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const payload = await req.json().catch(() => null);
    if (!payload || typeof payload.photoId !== "string")
      throw new ApiError(400, "Select a photo.");
    const { photo, couple, client } = await loadPhoto(req, payload.photoId);
    const admin = adminClient();
    const mapping = await admin
      .from("drive_files")
      .select("drive_id")
      .eq("photo_id", photo.id)
      .eq("couple_id", couple)
      .maybeSingle();
    if (mapping.error)
      throw new ApiError(
        503,
        "Drive mapping table is not ready. Run the Supabase schema.",
      );
    let driveId = mapping.data?.drive_id;
    if (!driveId) {
      const path = photo.data.storagePath;
      const ext = videoExtension(photo.data.mime);
      if (
        typeof path !== "string" ||
        path !== couple + "/" + photo.owner_id + "/" + photo.id + "." + (ext || "jpg")
      )
        throw new ApiError(400, "No staged photo is available.");
      const token = await getGoogleToken();
      const staged = await client.storage.from("couple-media").download(path);
      if (staged.error || !staged.data)
        throw new ApiError(404, "The staged photo is not available.");
      if (staged.data.size > (ext ? videoLimit : 3145728))
        throw new ApiError(413, "Photo exceeds the staging size limit.");
      const album = photo.data.albumId
        ? await client
            .from("world_items")
            .select("data")
            .eq("id", photo.data.albumId)
            .eq("kind", "album")
            .eq("couple_id", couple)
            .maybeSingle()
        : null;
      driveId = await uploadToDrive(
        token,
        photo,
        staged.data,
        String(album?.data?.data?.title || "Unsorted photos"),
      );
      const record = await admin
        .from("drive_files")
        .upsert(
          { photo_id: photo.id, couple_id: couple, drive_id: driveId },
          { onConflict: "photo_id" },
        );
      if (record.error)
        throw new ApiError(
          503,
          "Drive upload completed but saving its private reference failed. Retry transfer to recover it.",
        );
    }
    const data = { ...photo.data, driveId, storagePath: null };
    const update = await admin
      .from("world_items")
      .update({ data, updated_at: new Date().toISOString() })
      .eq("id", photo.id)
      .eq("couple_id", couple)
      .select("*")
      .single();
    if (update.error)
      throw new ApiError(
        503,
        "The Drive photo is saved; retry to reconnect it to the archive.",
      );
    if (photo.data.storagePath)
      await admin.storage.from("couple-media").remove([photo.data.storagePath]); // only after durable reference
    return Response.json(
      { item: update.data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    return errorResponse(e);
  }
}
