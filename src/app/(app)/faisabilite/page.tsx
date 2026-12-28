import type { Metadata } from "next";
import { Nouvelle } from "@/components/faisabilite/Nouvelle";
import { Reserve } from "@/components/offres/Reserve";
import { couvre } from "@/config/offres";
import { getUser } from "@/lib/server/auth";
import { iaPrete } from "@/lib/server/faisabilite/ia";

export const metadata: Metadata = { title: "Études de faisabilité" };
export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const user = await getUser();
  if (!couvre(user?.plan, "ultime")) return <Reserve min="ultime" bientot={!iaPrete()} title="Que peut-on construire ici ?">Choisissez un terrain : Conforva lit le règlement d&apos;urbanisme, relève les contraintes et compare jusqu&apos;à trois projets, avec plan de masse, volumes, surfaces et nombre de logements. Le tout dans un PDF à votre nom.</Reserve>;
  const { p } = await searchParams;
  return <Nouvelle prete={iaPrete()} depart={(p ?? "").split(",").filter((i) => /^[0-9A-Z]{14}$/.test(i)).slice(0, 10)} />;
}
