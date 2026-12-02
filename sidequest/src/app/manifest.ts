import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sidequest",
    short_name: "Sidequest",
    description: "I'm bored. Fix it. Three great family adventures in five seconds.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7efe3",
    theme_color: "#f7efe3",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
