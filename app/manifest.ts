import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "adiosciaociao",
    short_name: "ciaociao",
    start_url: "/",
    display: "standalone",
    background_color: "#f8f2e9",
    theme_color: "#f4ebdf",
    icons: [
      { src: "/images/reference-images/adiosciaociao-transparent-stickers/stickers/adios-ciaociao-heart.png", sizes: "1536x1024", type: "image/png" },
    ],
  };
}
