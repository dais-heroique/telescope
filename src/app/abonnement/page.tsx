import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Actualiser } from "@/components/offres/Actualiser";
import { BoutonStripe } from "@/components/offres/BoutonStripe";
import { Tarifs } from "@/components/offres/Tarifs";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { isPlan, offre } from "@/config/offres";
import { abonnementDe, synchroniser } from "@/lib/server/abonnement";
import { ACCESS_USER, getUser } from "@/lib/server/auth";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Abonnement", robots: { index: false } };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Relit Stripe au retour du paiement ou de la gestion, et quand un client connu n'a pas (encore) d'offre. */
async function etat(id: string, retour: boolean) {
  const a = await abonnementDe(id);
  if (!a || (a.plan && !retour)) return a;
  return synchroniser(id).then((r) => r.abo, (e) => (console.error("[abonnement]", (e as Error).message), a));
}

export default async function Page({ searchParams }: P) {
  const sp = await searchParams;
  const user = await getUser();
  if (!user) redirect("/login?next=/abonnement");
  const partage = user.id === ACCESS_USER;
  const abo = partage ? null : await etat(user.id, typeof sp.retour === "string");
  const plan = partage ? "pro" : (abo?.plan ?? null);
  const attente = sp.retour === "paiement" && !plan;
  const choix = isPlan(sp.offre) ? sp.offre : null;

  return (
    <div className={titre.variable}>
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
        <Link href="/" aria-label="Accueil Conforva"><Logo /></Link>
        <Button asChild variant="ghost"><Link href="/compte">Mon compte</Link></Button>
      </header>
      <main className="mx-auto max-w-4xl px-5 pb-16 pt-6">
        {attente ? (
          <>
            <Actualiser />
            <h1 className="titre text-4xl font-bold">Paiement en cours de confirmation</h1>
            <p className="mt-3 text-muted-foreground" role="status">Votre banque valide le paiement. Cette page se met à jour toute seule.</p>
          </>
        ) : plan ? (
          <>
            <h1 className="titre text-4xl font-bold">{sp.retour === "paiement" ? "C'est payé, bienvenue" : `Vous avez l'offre ${offre(plan).nom}`}</h1>
            <p className="mt-3 text-muted-foreground">
              {partage ? "Le code d'accès ouvre toutes les fonctions, sans abonnement." : sp.retour === "paiement" ? `L'offre ${offre(plan).nom} est active. Vous recevez la facture par e-mail ou depuis la gestion de l'abonnement.` : null}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg"><Link href="/carte">Ouvrir la carte</Link></Button>
              {plan === "pro" && <Button asChild size="lg" variant="outline"><Link href="/claude">Connecter Claude</Link></Button>}
            </div>
          </>
        ) : (
          <>
            <h1 className="titre text-4xl font-bold sm:text-5xl">Choisissez votre offre</h1>
            <p className="mt-3 text-muted-foreground">Sans engagement : vous pouvez changer d&apos;offre ou arrêter à tout moment.</p>
          </>
        )}
        {!partage && !attente && (
          <div className="mt-10">
            <Tarifs
              titre="h2"
              action={(o) =>
                o.id === plan ? (
                  <p className={`flex h-11 items-center font-medium ${o.id === "pro" ? "text-vif" : "text-beacon"}`}>Votre offre actuelle</p>
                ) : (
                  <BoutonStripe plan={o.id} size="lg" className="w-full" variant={o.id === "pro" ? "vif" : choix === "essentiel" ? "default" : "outline"}>
                    {plan ? `Passer à ${o.nom}` : `Choisir ${o.nom}`}
                  </BoutonStripe>
                )
              }
            />
            <p className="mt-5 text-sm text-muted-foreground">Paiement par carte sur la page sécurisée de Stripe. Conforva ne voit pas votre numéro de carte.</p>
          </div>
        )}
      </main>
    </div>
  );
}
