import type { Metadata, Viewport } from "next";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/parisienne/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "adiosciaociao",
  description: "A private little world for two.",
  applicationName: "adiosciaociao",
  robots: { index: false, follow: false },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "adiosciaociao",
    statusBarStyle: "default",
  },
  icons: { icon: "/images/reference-images/adiosciaociao-transparent-stickers/stickers/adios-ciaociao-heart.png", apple: "/images/reference-images/adiosciaociao-transparent-stickers/stickers/adios-ciaociao-heart.png" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f4ebdf",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
