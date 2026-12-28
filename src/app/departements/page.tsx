import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ChoixDepartements } from "@/components/offres/ChoixDepartements";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { getUser } from "@/lib/server/auth";
import { choixDe } from "@/lib/server/zones";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Mes départements", robots: { index: false } };

export default async function Page() {
  const user = await getUser();
  if (!user) redirect("/login?next=/departements");
  if (!user.plan) redirect("/abonnement");
  const choix = await choixDe(user.id, user.plan);
  if (!choix) redirect("/carte"); // toute la France
  return (
    <div className={titre.variable}>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Link href="/" aria-label="Accueil Conforva"><Logo /></Link>
        <Button asChild variant="ghost"><Link href="/compte">Mon compte</Link></Button>
      </header>
      <ChoixDepartements plan={user.plan} choix={choix} />
    </div>
  );
}
