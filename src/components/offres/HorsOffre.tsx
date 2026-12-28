"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { offre } from "@/config/offres";
import { nomDep } from "@/lib/geo/departements";
import { useAcces } from "./contexte";

/** Bien situé hors des départements ouverts : ajouter le département s'il reste de la place, sinon prendre l'offre du dessus. */
export function HorsOffre({ dep, className = "" }: { dep: string; className?: string }) {
  const { plan, deps } = useAcces();
  const place = (deps?.length ?? 0) < (offre(plan).departements ?? 0);
  const plus = plan === "essentiel" ? offre("avance") : offre("pro");
  return (
    <div className={`space-y-3 text-sm ${className}`}>
      <p className="font-medium">{nomDep(dep)} n&apos;est pas dans votre offre.</p>
      {place ? (
        <Button asChild size="sm"><Link href="/departements">Ajouter ce département</Link></Button>
      ) : (
        <>
          <p className="text-muted-foreground">L&apos;offre {plus.nom} {plus.departements ? `comprend ${plus.departements} départements` : "couvre toute la France"}, à {plus.prix} € par mois.</p>
          <Button asChild size="sm"><Link href={`/abonnement?offre=${plus.id}`}>Voir l&apos;offre {plus.nom}</Link></Button>
        </>
      )}
    </div>
  );
}
