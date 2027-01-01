import type { MetadataRoute } from "next";

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/oauth/", "/carte", "/crm", "/courriers", "/etudes", "/parcelle/", "/compte", "/claude", "/abonnement", "/faisabilite", "/departements"] }, sitemap: `${site}/sitemap.xml` };
}
