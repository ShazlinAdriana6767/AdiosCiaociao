import decorations from "@/public/images/reference-images/adiosciaociao-fridge-decor/fridge-decor/assets.json";

export const stickers = decorations.map(({name,file}) => ({
  name, src: "/images/reference-images/adiosciaociao-fridge-decor/fridge-decor/" + file,
}));
export const favourites = ["Birthday", "Favourite drink", "Favourite food", "Favourite movie", "Favourite song", "Favourite colour", "Gift ideas", "Little details"];
export const finishes = {
  Silver: "#ced0c8", Blush: "#efc6d1", Sage: "#bccdb5", Butter: "#f3dcac",
  Sky: "#bbd3e3", Lilac: "#d2c6e4", Cream: "#f6ead8",
};

export function boardImage(data: Record<string, unknown>) {
  if (typeof data.image === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(data.image))
    return data.image;
  return stickers.find((s) => s.src === data.sticker)?.src;
}

// A board decoration is stored with its note, never as an archive asset.
// Keep the data URL below the existing JSON row limit and preserve transparency.
export async function makeDecoration(file: File) {
  if (!file.type.startsWith("image/") || file.size > 30 * 1024 * 1024)
    throw Error("Choose a picture under 30 MB.");
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    for (const side of [640, 480, 360, 240, 160]) {
      const ratio = Math.min(1, side / Math.max(img.width, img.height));
      canvas.width = Math.max(1, Math.round(img.width * ratio));
      canvas.height = Math.max(1, Math.round(img.height * ratio));
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const result = canvas.toDataURL("image/webp", 0.86);
      if (result.length < 155000) return result;
    }
    throw Error("Try a smaller picture.");
  } finally {
    URL.revokeObjectURL(src);
  }
}
