import { adminClient, authorize, ApiError, errorResponse } from "@/lib/drive-server";
import { videoExtension, videoLimit } from "@/lib/media";

// Send bytes directly to private storage, keeping large bodies out of Next.js.
export async function POST(req: Request) {
  try {
    const { user, couple } = await authorize(req);
    const { id, mime, size, details } = await req.json();
    const ext = videoExtension(mime);
    if (!ext || !Number.isSafeInteger(size) || size < 1 || size > videoLimit)
      throw new ApiError(400, "Choose an MP4, MOV or WebM up to 50 MB.");
    const admin = adminClient();
    const storage = admin.storage.from("couple-media");
    const key = id ?? crypto.randomUUID();
    if (typeof key !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(key))
      throw new ApiError(400, "Invalid upload ID.");
    const path = [couple, user.id, key + "." + ext].join("/");
    if (!id) {
      const { data, error } = await storage.createSignedUploadUrl(path);
      if (error) throw new ApiError(503, "Could not prepare video storage.");
      return Response.json({ id: key, path, token: data.token }, { headers: { "Cache-Control": "no-store" } });
    }
    const { data: info } = await storage.info(path);
    if (!info || Number(info.size ?? info.metadata?.size) !== size ||
        (info.contentType ?? info.metadata?.mimetype) !== mime)
      throw new ApiError(400, "Could not verify the uploaded video.");
    const { data, error } = await admin.from("world_items").insert({
      id, couple_id: couple, owner_id: user.id, kind: "photo", visibility: "shared",
      data: {
        title: String(details?.title || "Video").slice(0, 100),
        albumId: String(details?.albumId || "").slice(0, 36),
        date: String(details?.date || "").slice(0, 10),
        caption: String(details?.caption || "").slice(0, 5000),
        storagePath: path, mime, size,
      },
    }).select().single();
    if (error) throw new ApiError(503, "Could not save the video to your archive.");
    return Response.json({ item: data });
  } catch (error) {
    return errorResponse(error);
  }
}
