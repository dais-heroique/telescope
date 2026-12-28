import type { MetadataRoute } from "next";

/** Nom et icônes quand le site est ajouté à l'écran d'accueil d'un téléphone ou installé sur un ordinateur. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Conforva", short_name: "Conforva", description: "Trouver le bien avant l'annonce.", lang: "fr",
    start_url: "/carte", display: "standalone", background_color: "#f5f8f4", theme_color: "#0f3d2e",
    icons: [192, 512].flatMap((s) => (["any", "maskable"] as const).map((purpose) => ({ src: `/logo/icone-${s}.png`, sizes: `${s}x${s}`, type: "image/png", purpose }))),
  };
}
