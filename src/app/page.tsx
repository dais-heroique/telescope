import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PiedDePage } from "@/components/accueil/Cadre";
import { DemoClaude } from "@/components/accueil/DemoClaude";
import { DemoEtude } from "@/components/accueil/DemoEtude";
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
  description: "Cherchez sur une carte de toute la France les maisons, immeubles et terrains qui correspondent à vos critères : surface, énergie, ventes passées, urbanisme, société propriétaire. Connectez Claude et étudiez ce qu'un terrain permet de construire.",
  alternates: { canonical: "/" },
  openGraph: { title: "Conforva : trouver le bien avant l'annonce", description: "Les données immobilières publiques de toute la France sur une seule carte.", type: "website", locale: "fr_FR", images: ["/accueil/partage.jpg"] },
};

const FICHE = [
  ["À qui appartient-elle ?", "Le nom de la société ou de l'organisme propriétaire, à part des entreprises qui occupent les lieux. Pour un particulier, le nom n'est pas public et Conforva ne l'affiche pas."],
  ["À quel prix ça se vend ici ?", "Les ventes enregistrées sur la parcelle et autour d'elle depuis cinq ans, avec le prix au m²."],
  ["Que peut-on y construire ?", "La zone du plan d'urbanisme, les permis accordés à proximité et la surface encore libre."],
  ["Dans quel état est le bâtiment ?", "L'année de construction, le nombre de logements et l'étiquette énergie."],
  ["Quels sont les risques ?", "Inondation, argile, mouvements de terrain, radon et risques recensés sur la commune."],
  ["Est-ce que ça peut se vendre bientôt ?", "Une note de 0 à 100, avec les raisons qui la font monter ou descendre. C'est une piste, pas une certitude."],
] as const;

const OUTILS = [
  ["Chercher", [
    "Dessiner une zone à la main, ou prendre tout ce qui est à 10 minutes à pied ou en voiture",
    "Repérer les terrains à diviser et les terrains nus au milieu des constructions",
    "Trouver les immeubles entiers détenus par une seule société",
    "Regrouper des parcelles voisines pour monter un projet",
  ]],
  ["Voir sur la carte", [
    "Les prix au m², l'étiquette énergie, l'âge des bâtiments",
    "Le plan d'urbanisme et les permis de construire récents",
    "Le réseau électrique et la puissance encore disponible",
    "Les zones protégées et les zones humides",
  ]],
  ["Passer à l'action", [
    "Écrire aux propriétaires\u00a0: courriers prêts à imprimer, refus de contact respectés",
    "Suivre chaque bien, noter vos échanges, planifier vos relances",
    "Sortir l'étude de marché d'une commune en PDF",
    "Exporter jusqu'à 100\u00a0000 lignes vers Excel",
  ]],
] as const;

const TITRE = "titre text-4xl font-bold leading-[1.08] lg:text-5xl lg:leading-[1.05]";

export default async function Accueil() {
  const etudesOuvertes = iaPrete();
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
          <Button asChild variant="ghost" className="hidden sm:inline-flex"><a href="#claude">Claude</a></Button>
          <Button asChild variant="ghost" className="hidden sm:inline-flex"><a href="#etudes">Études de terrain</a></Button>
          <Button asChild variant="ghost"><a href="#tarifs">Tarifs</a></Button>
          {!connecte && <Button asChild variant="ghost"><Link href="/login">Se connecter</Link></Button>}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-14 lg:pb-24 lg:pt-10">
          <div>
            <h1 className="titre text-5xl font-extrabold leading-[0.98] sm:text-6xl lg:text-7xl">Trouvez le bien avant l&apos;annonce.</h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
              Dites ce que vous cherchez : la carte montre où c&apos;est, partout en France. Claude peut trier à votre place, et une étude vous dit ce que le terrain permet de construire.
            </p>
            <div className="mt-8">{cta("default")}</div>
          </div>
          <Plan />
        </section>

        <section id="claude" className="scroll-mt-4 bg-[#0f3d2e] text-white">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className={`${TITRE} max-w-[20ch]`}>Connectez Claude, il cherche pour vous.</h2>
            <p className="mb-10 mt-4 max-w-[60ch] text-lg leading-relaxed text-white/80">
              Posez votre question avec vos mots. Claude interroge les données de Conforva, compare les biens et remplit votre suivi. Un bouton suffit pour le connecter, avec votre propre compte Claude.
            </p>
            <DemoClaude />
            <p className="mt-6 text-sm text-white/75">Exemples de conversation. Les chiffres viennent de Conforva, en décembre 2026. Compris dans l&apos;offre Pro.</p>
          </div>
        </section>

        <section id="etudes" className="scroll-mt-4 border-b">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className={`${TITRE} max-w-[22ch]`}>Choisissez un terrain, voyez ce qu&apos;on peut y construire.</h2>
            <p className="mb-10 mt-4 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
              L&apos;étude de faisabilité lit le règlement d&apos;urbanisme de la commune et propose jusqu&apos;à trois projets : plan sur le terrain, volumes, surfaces, logements et parking. Vous repartez avec un PDF.
            </p>
            <DemoEtude />
            <p className="mt-6 max-w-[75ch] text-sm text-muted-foreground">
              Terrain et bâtiments voisins réels, règles d&apos;urbanisme d&apos;exemple. C&apos;est une première étude, faite avant de voir un architecte : elle ne remplace ni son projet, ni l&apos;avis de la mairie. {etudesOuvertes ? "Comprise dans l’offre Ultime." : "Bientôt disponible, dans l’offre Ultime."}
            </p>
          </div>
        </section>

        <section className="border-b bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-20">
            <h2 className={TITRE}>Cliquez sur une parcelle, vous avez sa fiche.</h2>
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
          <h2 className={`${TITRE} max-w-[20ch]`}>Tout le travail de recherche au même endroit.</h2>
          <figure className="mt-8">
            <Image src={carte} alt="La carte Conforva sur Marseille : prix au m² par secteur, avec les filtres à gauche." sizes="(min-width: 1152px) 1112px, 100vw" className="w-full rounded-lg border shadow-sm" />
            <figcaption className="mt-2 text-sm text-muted-foreground">Les prix au m² à Marseille, secteur par secteur. Tous les départements sont couverts, outre-mer compris.</figcaption>
          </figure>
          <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {OUTILS.map(([t, l]) => (
              <div key={t}>
                <h3 className="titre text-2xl font-bold">{t}</h3>
                <ul className="mt-3 divide-y border-t">
                  {l.map((x) => <li key={x} className="py-3 leading-relaxed text-muted-foreground">{x}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section id="tarifs" className="scroll-mt-4 border-t bg-card">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className={TITRE}>{ESSAI_JOURS} jours gratuits, puis sans engagement.</h2>
            <p className="mt-4 max-w-[60ch] leading-relaxed text-muted-foreground">Choisissez une offre et essayez-la en entier. Si vous arrêtez avant la fin des {ESSAI_JOURS} jours, vous ne payez rien.</p>
            <div className="mt-8">
              <Tarifs action={(o) => o.id === "ultime" && !etudesOuvertes ? (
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
