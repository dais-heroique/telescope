import Link from "next/link";
import { Button } from "@/components/ui/button";
import { offre } from "@/config/offres";

/** Page réservée à l'offre Pro. */
export function Reserve({ title, children }: { title: string; children: React.ReactNode }) {
  const pro = offre("pro");
  return (
    <main className="mx-auto max-w-2xl px-5 py-6">
      <Link href="/carte" className="text-sm text-muted-foreground hover:underline">← Carte</Link>
      <h1 className="titre mt-2 text-3xl font-bold">{title}</h1>
      <p className="mt-3 max-w-[60ch] leading-relaxed text-muted-foreground">{children}</p>
      <p className="mt-3">Compris dans l&apos;offre {pro.nom}, à {pro.prix} € par mois.</p>
      <Button asChild size="lg" className="mt-6"><Link href="/abonnement?offre=pro">Passer à {pro.nom}</Link></Button>
    </main>
  );
}
