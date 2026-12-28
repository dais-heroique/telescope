import { couvre } from "@/config/offres";
import type { Metadata } from "next";
import { ClaudeConnect } from "@/components/claude/ClaudeConnect";
import { Reserve } from "@/components/offres/Reserve";
import { SITE_URL } from "@/lib/env";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Connecter Claude" };
export default async function Page() {
  const user = await getUser();
  if (!couvre(user?.plan, "pro")) return <Reserve min="pro" title="Claude cherche pour vous">Demandez en une phrase « trouve-moi les immeubles d&apos;Annecy détenus par une société et classés F ou G » : Claude fouille la carte, lit les fiches et range les bonnes pistes dans votre suivi.</Reserve>;
  return <ClaudeConnect url={`${SITE_URL.replace(/\/$/, "")}/api/mcp`} />;
}
