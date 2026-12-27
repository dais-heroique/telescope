import type { MetadataRoute } from "next";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/inscription", "/confidentialite", "/mentions-legales"].map((p) => ({ url: `${site}${p || "/"}` }));
}
