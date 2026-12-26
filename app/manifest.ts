import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Neatly — Family Budget",
    short_name: "Neatly",
    description: "Budżet rodzinny. Money, neatly.",
    id: "/",
    lang: "pl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#FBFBFB",
    theme_color: "#FBFBFB",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      // Android sam przycina ikone do kola albo kwadratu, wiec ta ma tlo az do krawedzi.
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      {
        src: "/neatly-icon.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
