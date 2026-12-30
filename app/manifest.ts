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
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
