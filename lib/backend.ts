import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Item } from "./model";
export const cloudConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);
export const cloudMisconfigured =
  Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  ) && !cloudConfigured;
export const supabase: SupabaseClient | null = cloudConfigured
  ? createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    )
  : null;
const DB_NAME = "adiosciaociao-media-v1";
async function mediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const q = indexedDB.open(DB_NAME, 1);
    q.onupgradeneeded = () => q.result.createObjectStore("media");
    q.onsuccess = () => resolve(q.result);
    q.onerror = () => reject(q.error);
    q.onblocked = () =>
      reject(
        Error(
          "Browser storage is blocked. Close other adiosciaociao tabs and try again.",
        ),
      );
  });
}
export async function saveLocalMedia(id: string, blob: Blob) {
  const db = await mediaDb();
  return new Promise<void>((resolve, reject) => {
    const t = db.transaction("media", "readwrite");
    t.objectStore("media").put(blob, id);
    t.oncomplete = () => {
      db.close();
      resolve();
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}
export async function getLocalMedia(id: string): Promise<Blob | null> {
  const db = await mediaDb();
  return new Promise((resolve, reject) => {
    const q = db.transaction("media").objectStore("media").get(id);
    q.onsuccess = () => {
      db.close();
      resolve(q.result ?? null);
    };
    q.onerror = () => {
      db.close();
      reject(q.error);
    };
  });
}
export async function removeLocalMedia(id: string) {
  const db = await mediaDb();
  return new Promise<void>((resolve, reject) => {
    const t = db.transaction("media", "readwrite");
    t.objectStore("media").delete(id);
    t.oncomplete = () => {
      db.close();
      resolve();
    };
    t.onerror = () => {
      db.close();
      reject(t.error);
    };
  });
}
export async function compressImage(file: Blob, maxSide = 1900): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|gif|avif|heic|heif)$/.test(file.type))
    throw Error(
      "Choose a supported image (JPEG, PNG, WebP, or a format your browser can decode).",
    );
  if (file.size > 30 * 1024 * 1024)
    throw Error("Choose an image smaller than 30 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    let decodeTimer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        img.decode(),
        new Promise<never>((_, reject) => {
          decodeTimer = setTimeout(
            () =>
              reject(Error("Photo decoding timed out. Try a smaller JPEG.")),
            15000,
          );
        }),
      ]);
    } finally {
      if (decodeTimer) clearTimeout(decodeTimer);
    }
    const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * ratio));
    c.height = Math.max(1, Math.round(img.height * ratio));
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    let quality = 0.9;
    let b = canvasBlob(c, "image/jpeg", quality);
    while (b.size > 2.5 * 1024 * 1024 && quality > 0.42) {
      quality -= 0.12;
      b = canvasBlob(c, "image/jpeg", quality);
    }
    if (b.size > 3 * 1024 * 1024)
      throw Error("Image is too large after compression. Try a smaller image.");
    return b;
  } catch (e) {
    throw Error(
      e instanceof Error
        ? e.message
        : "This image cannot be decoded by your browser.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function token() {
  if (!supabase) throw Error("Cloud mode is not configured.");
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw Error("Sign in again to continue.");
  return data.session.access_token;
}
export async function request(path: string, options: RequestInit = {}) {
  const access = await token();
  const resp = await fetch(path, {
    ...options,
    headers: {
      ...options.headers,
      Authorization: "Bearer " + access,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  if (!resp.ok) {
    const msg = await resp.json().catch(() => ({ error: "Request failed" }));
    throw Error(msg.error || "Request failed");
  }
  return resp;
}
export async function photoBlob(
  item: Item,
  cloud: boolean,
): Promise<Blob | null> {
  if (!cloud)
    return item.data.assetId ? getLocalMedia(item.data.assetId) : null;
  if (item.data.driveId) {
    return (
      await request("/api/drive/photo/" + encodeURIComponent(item.id))
    ).blob();
  }
  if (!item.data.storagePath || !supabase) return null;
  const { data, error } = await supabase.storage
    .from("couple-media")
    .download(item.data.storagePath);
  if (error) throw Error(error.message);
  return data;
}
export function canvasBlob(canvas: HTMLCanvasElement, mime = "image/png", quality?: number) {
  const encoded = canvas.toDataURL(mime, quality).split(",")[1];
  if (!encoded) throw Error("The canvas could not be exported.");
  const byteString = atob(encoded);
  const bytes = new Uint8Array(byteString.length);
  for (let i = 0; i < byteString.length; i++) bytes[i] = byteString.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}
