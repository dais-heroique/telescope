import { couvre } from "@/config/offres";
import type { Metadata } from "next";
import { ClaudeConnect } from "@/components/claude/ClaudeConnect";
import { Reserve } from "@/components/offres/Reserve";
import { SITE_URL } from "@/lib/env";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Connecter Claude" };
export default async function Page() {
  const user = await getUser();
  if (!couvre(user?.plan, "pro")) return <Reserve min="pro" title="Connecter Claude">Reliez votre compte Claude à Conforva pour chercher des biens, consulter les fiches et compléter votre CRM. Exemple : « Trouve les immeubles d&apos;Annecy détenus par une société et classés F ou G ».</Reserve>;
  return <ClaudeConnect url={`${SITE_URL.replace(/\/$/, "")}/api/mcp`} />;
}
