import Link from "next/link";
import { Button } from "@/components/ui/button";
import { offre, type Plan } from "@/config/offres";

/** Page réservée à partir de l'offre `min`. */
export function Reserve({ title, min, bientot, children }: { title: string; min: Plan; /** Offre pas encore en vente. */ bientot?: boolean; children: React.ReactNode }) {
  const o = offre(min);
  return (
    <main className="mx-auto max-w-2xl px-5 py-6">
      <Link href="/carte" className="text-sm text-muted-foreground hover:underline">← Carte</Link>
      <h1 className="titre mt-2 text-3xl font-bold">{title}</h1>
      <p className="mt-3 max-w-[60ch] leading-relaxed text-muted-foreground">{children}</p>
      <p className="mt-3">Compris dans l&apos;offre {o.nom}, à {o.prix} € par mois.</p>
      {bientot ? <p className="mt-6 font-medium">Cette offre ouvre bientôt.</p> : <Button asChild size="lg" className="mt-6"><Link href={`/abonnement?offre=${o.id}`}>Passer à {o.nom}</Link></Button>}
    </main>
  );
}
