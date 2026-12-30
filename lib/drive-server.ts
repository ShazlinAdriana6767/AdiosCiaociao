import "server-only";
import { mediaMime, videoExtension } from "./media";
import { createClient } from "@supabase/supabase-js";
import type { Item } from "./model";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
const googleBase = "https://www.googleapis.com/drive/v3";
const uploadBase = "https://www.googleapis.com/upload/drive/v3";
export const configured = () =>
  Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
export async function authorize(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new ApiError(503, "Supabase is not configured.");
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer "))
    throw new ApiError(401, "Sign in to continue.");
  const client = createClient(url, key, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(auth.slice(7));
  if (error || !data.user) throw new ApiError(401, "Your session has expired.");
  const m = await client
    .from("couple_members")
    .select("couple_id")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (m.error || !m.data)
    throw new ApiError(403, "You have no invitation to this space.");
  return { client, user: data.user, couple: m.data.couple_id as string };
}
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new ApiError(503, "Drive server credentials are not configured.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
export async function getGoogleToken() {
  if (!configured())
    throw new ApiError(
      503,
      "Google Drive is not configured. Follow the setup steps in README.md.",
    );
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
    grant_type: "refresh_token",
  });
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: params,
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token)
    throw new ApiError(
      502,
      "Google Drive account needs to be reconnected. Check the server refresh token.",
    );
  return j.access_token as string;
}
async function google(path: string, token: string, init: RequestInit = {}) {
  const r = await fetch(path, {
    ...init,
    headers: { ...init.headers, Authorization: "Bearer " + token },
    cache: "no-store",
  });
  if (!r.ok) {
    if (r.status === 404)
      throw new ApiError(
        404,
        "The Drive file or folder is no longer available.",
      );
    if (r.status === 403 || r.status === 429)
      throw new ApiError(
        502,
        "Google Drive access or quota limit reached. Check the connected account.",
      );
    throw new ApiError(502, "Google Drive could not complete the request.");
  }
  return r;
}
function qString(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}
async function findByProperty(
  token: string,
  key: string,
  value: string,
  parent?: string,
) {
  const q = [
    "trashed = false",
    "appProperties has { key='" +
      qString(key) +
      "' and value='" +
      qString(value) +
      "' }",
    ...(parent ? ["'" + qString(parent) + "' in parents"] : []),
  ].join(" and ");
  const params = new URLSearchParams({
    q,
    fields: "files(id,name,mimeType),nextPageToken",
    pageSize: "10",
    spaces: "drive",
  });
  const j = await (await google(googleBase + "/files?" + params, token)).json();
  return j.files?.[0]?.id as string | undefined;
}
async function folder(
  token: string,
  name: string,
  key: string,
  value: string,
  parent?: string,
) {
  const existing = await findByProperty(token, key, value, parent);
  if (existing) return existing;
  const metadata = {
    name: name.slice(0, 100),
    mimeType: "application/vnd.google-apps.folder",
    appProperties: { [key]: value },
    ...(parent ? { parents: [parent] } : {}),
  };
  const data = await (
    await google(googleBase + "/files?fields=id", token, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(metadata),
    })
  ).json();
  if (!data.id) throw new ApiError(502, "Could not create the Drive folder.");
  return data.id as string;
}
export async function getRoot(token: string, couple: string) {
  const explicit = process.env.GOOGLE_DRIVE_ROOT_ID;
  if (explicit) {
    await google(
      googleBase +
        "/files/" +
        encodeURIComponent(explicit) +
        "?fields=id,mimeType",
      token,
    );
    return explicit;
  }
  return folder(token, "adiosciaociao", "adiosRoot", couple);
}
export async function uploadToDrive(
  token: string,
  photo: Item,
  blob: Blob,
  albumTitle: string,
) {
  const existing = await findByProperty(token, "adiosPhoto", photo.id);
  if (existing) return existing;
  const root = await getRoot(token, photo.couple_id);
  const year = String(photo.data.date || new Date().toISOString()).slice(0, 4);
  const yearly = await folder(
    token,
    /^\d{4}$/.test(year) ? year : "Memories",
    "adiosYear",
    photo.couple_id + "-" + year,
    root,
  );
  const parent = await folder(
    token,
    albumTitle || "Unsorted photos",
    "adiosAlbum",
    photo.data.albumId || "unsorted",
    yearly,
  );
  const name =
    (String(photo.data.title || "memory")
      .replace(/[\\/\n\r\x00-\x1f]/g, "-")
      .slice(0, 90) || "memory") + "." + (videoExtension(photo.data.mime) || "jpg");
  const metadata = {
    name,
    mimeType: mediaMime(photo.data.mime),
    parents: [parent],
    appProperties: { adiosPhoto: photo.id },
  };
  const boundary = "adios_" + crypto.randomUUID().replaceAll("-", "");
  const head =
    "--" +
    boundary +
    "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
    JSON.stringify(metadata) +
    "\r\n--" +
    boundary +
    "\r\nContent-Type: " + metadata.mimeType + "\r\n\r\n";
  const body = new Blob([head, blob, "\r\n--" + boundary + "--\r\n"]);
  const j = await (
    await google(uploadBase + "/files?uploadType=multipart&fields=id", token, {
      method: "POST",
      headers: { "Content-Type": "multipart/related; boundary=" + boundary },
      body,
    })
  ).json();
  if (!j.id) throw new ApiError(502, "Drive did not return a file ID.");
  return j.id as string;
}
export async function readPhoto(token: string, id: string) {
  return google(
    googleBase + "/files/" + encodeURIComponent(id) + "?alt=media",
    token,
  );
}
export async function loadPhoto(req: Request, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id))
    throw new ApiError(400, "Invalid photo ID.");
  const a = await authorize(req);
  const p = await a.client
    .from("world_items")
    .select("*")
    .eq("id", id)
    .eq("kind", "photo")
    .eq("couple_id", a.couple)
    .maybeSingle();
  if (p.error || !p.data)
    throw new ApiError(404, "Photo not found or not shared with you.");
  return { ...a, photo: p.data as Item };
}
export function errorResponse(error: unknown) {
  const e =
    error instanceof ApiError
      ? error
      : new ApiError(
          500,
          "Something went wrong on the server. Check your configuration.",
        );
  return Response.json(
    { error: e.message },
    { status: e.status, headers: { "Cache-Control": "no-store" } },
  );
}
