export const videoLimit = 50 * 1024 * 1024;
export function videoExtension(mime: unknown) {
  switch (mime) {
    case "video/mp4": return "mp4";
    case "video/quicktime": return "mov";
    case "video/webm": return "webm";
    default: return "";
  }
}
export function mediaMime(mime: unknown): string {
  return typeof mime === "string" && videoExtension(mime) ? mime : "image/jpeg";
}
