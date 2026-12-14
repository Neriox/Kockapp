import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Unser Kochbuch – Familien-Rezepte & Thermomix",
    short_name: "Kochbuch",
    description:
      "Privates Familien-Kochbuch mit intelligenter Personen-Skalierung, Thermomix-Kochmodus und FamilyOS-Einkaufsliste.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#FAF6F0",
    theme_color: "#C4562B",
    lang: "de",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
