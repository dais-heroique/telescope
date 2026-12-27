"use client";

import { Analytics } from "@vercel/analytics/next";

/** Compteur de visites Vercel. Les paramètres d'adresse (connexion, autorisation du connecteur Claude) ne sont jamais envoyés. */
export function VisitCounter() {
  return <Analytics beforeSend={(e) => ({ ...e, url: e.url.split(/[?#]/)[0] })} />;
}
