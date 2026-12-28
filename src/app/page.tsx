import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PiedDePage } from "@/components/accueil/Cadre";
import { Plan } from "@/components/accueil/Plan";
import { Tarifs } from "@/components/offres/Tarifs";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { ESSAI_JOURS } from "@/config/offres";
import { getUser } from "@/lib/server/auth";
import { iaPrete } from "@/lib/server/faisabilite/ia";
import { titre } from "./fonts";
import carte from "../../public/accueil/carte.webp";

export const metadata: Metadata = {
  title: { absolute: "Conforva : trouver le bien avant l'annonce" },
  description: "Cherchez sur une carte de toute la France les maisons, immeubles et terrains qui correspondent à vos critères : surface, énergie, ventes passées, urbanisme, société propriétaire.",
  alternates: { canonical: "/" },
  openGraph: { title: "Conforva : trouver le bien avant l'annonce", description: "Les données immobilières publiques de toute la France sur une seule carte.", type: "website", locale: "fr_FR", images: ["/accueil/partage.jpg"] },
};

const FICHE = [
  ["À qui appartient-elle ?", "Le nom de la société ou de l'organisme propriétaire, à part des entreprises qui occupent les lieux. Pour un particulier, le nom n'est pas public et Conforva ne l'affiche pas."],
  ["À quel prix ça se vend ici ?", "Les ventes enregistrées sur la parcelle et autour d'elle depuis cinq ans, avec le prix au m²."],
  ["Que peut-on y construire ?", "La zone du plan d'urbanisme, les permis accordés à proximité et la surface encore libre."],
  ["Dans quel état est le bâtiment ?", "L'année de construction, le nombre de logements et l'étiquette énergie."],
  ["Est-ce que ça peut se vendre bientôt ?", "Une estimation de 0 à 100, avec les raisons qui la font monter ou descendre. C'est une piste, pas une certitude."],
] as const;

const SUITE = [
  ["Cherchez", "Par type de bien, surface, étiquette énergie, date de vente ou propriétaire, dans une ville ou une zone que vous dessinez."],
  ["Suivez", "Gardez les biens intéressants, notez vos échanges et planifiez vos relances."],
  ["Écrivez", "Préparez les courriers aux propriétaires en PDF. Ceux qui ne veulent plus être contactés sont écartés d'office."],
] as const;

export default async function Accueil() {
  const connecte = Boolean(await getUser().catch(() => null));
  const cta = (variant: "default" | "vif") => connecte ? (
    <Button asChild variant={variant} size="lg"><Link href="/carte">Ouvrir la carte</Link></Button>
  ) : (
    <Button asChild variant={variant} size="lg"><Link href="/inscription">Essayer {ESSAI_JOURS} jours gratuitement</Link></Button>
  );
  return (
    <div className={titre.variable}>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Logo />
        <nav className="flex items-center gap-1" aria-label="Principal">
          <Button asChild variant="ghost"><a href="#tarifs">Tarifs</a></Button>
          {!connecte && <Button asChild variant="ghost"><Link href="/login">Se connecter</Link></Button>}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-14 lg:pb-24 lg:pt-10">
          <div>
            <h1 className="titre text-5xl font-extrabold leading-[0.98] sm:text-6xl lg:text-7xl">Trouvez le bien avant l&apos;annonce.</h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
              Conforva réunit sur une carte ce que l&apos;État publie sur chaque parcelle de France. Vous dites ce que vous cherchez, la carte vous montre où c&apos;est.
            </p>
            <div className="mt-8">{cta("default")}</div>
          </div>
          <Plan />
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-20">
            <h2 className="titre text-4xl font-bold leading-[1.08] lg:text-5xl lg:leading-[1.05]">Cliquez sur une parcelle, vous avez sa fiche.</h2>
            <dl className="divide-y">
              {FICHE.map(([q, r]) => (
                <div key={q} className="py-4 first:pt-0 last:pb-0">
                  <dt className="font-semibold">{q}</dt>
                  <dd className="mt-1 max-w-[62ch] leading-relaxed text-muted-foreground">{r}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
          <h2 className="titre max-w-[18ch] text-4xl font-bold leading-[1.08] lg:text-5xl lg:leading-[1.05]">De la carte au premier contact.</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-3 sm:gap-8">
            {SUITE.map(([t, d]) => (
              <div key={t} className="border-t-2 border-primary pt-3">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1 leading-relaxed text-muted-foreground">{d}</p>
              </div>
            ))}
          </div>
          <figure className="mt-10">
            <Image src={carte} alt="La carte Conforva sur Marseille : prix au m² par secteur, avec les filtres à gauche." sizes="(min-width: 1152px) 1112px, 100vw" className="w-full rounded-lg border shadow-sm" />
            <figcaption className="mt-2 text-sm text-muted-foreground">Les prix au m² à Marseille, secteur par secteur. Outre-mer compris, tous les départements sont couverts.</figcaption>
          </figure>
        </section>

        <section id="tarifs" className="scroll-mt-4 border-t bg-card">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className="titre text-4xl font-bold leading-[1.08] lg:text-5xl lg:leading-[1.05]">{ESSAI_JOURS} jours gratuits, puis sans engagement.</h2>
            <p className="mt-4 max-w-[60ch] leading-relaxed text-muted-foreground">Choisissez une offre et essayez-la en entier. Si vous arrêtez avant la fin des {ESSAI_JOURS} jours, vous ne payez rien.</p>
            <div className="mt-8">
              <Tarifs action={(o) => o.id === "ultime" && !iaPrete() ? (
                <p className="flex h-11 items-center font-medium text-muted-foreground">Bientôt disponible</p>
              ) : (
                <Button asChild size="lg" className="w-full" variant={o.id === "pro" ? "vif" : "outline"}>
                  <Link href={connecte ? `/abonnement?offre=${o.id}` : `/inscription?next=${encodeURIComponent(`/abonnement?offre=${o.id}`)}`}>{connecte ? `Choisir ${o.nom}` : `Essayer ${o.nom}`}</Link>
                </Button>
              )} />
            </div>
          </div>
        </section>

        <section className="bg-[#0f3d2e] text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-12">
            <h2 className="titre text-3xl font-bold lg:text-4xl">Commencez par votre ville.</h2>
            {cta("vif")}
          </div>
        </section>
      </main>
      <PiedDePage />
    </div>
  );
}
