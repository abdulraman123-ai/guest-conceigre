import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/workspace",
    name: "GuestLoop",
    short_name: "GuestLoop",
    description: "A mobile hotel operations workspace for real hotel information and guest requests.",
    start_url: "/workspace",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait-primary",
    background_color: "#f5f1e8",
    theme_color: "#f5f1e8",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/guestloop-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
