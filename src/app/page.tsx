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
import { FAQ } from "@/config/accueil/faq";
import { ESSAI_JOURS, OFFRES } from "@/config/offres";
import { getUser } from "@/lib/server/auth";
import { iaPrete } from "@/lib/server/faisabilite/ia";
import { titre } from "./fonts";
import carte from "../../public/accueil/carte.webp";

const TITLE = "Logiciel de prospection immobilière et foncière | Conforva";
const DESCRIPTION = `Cadastre, ventes DVF, DPE, PLU et propriétaires sur une seule carte. Trouvez des terrains, maisons et immeubles à prospecter. Essai gratuit ${ESSAI_JOURS} jours.`;
export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: { title: TITLE, description: DESCRIPTION, url: "/", siteName: "Conforva", type: "website", locale: "fr_FR", images: [{ url: "/accueil/partage.jpg", width: 1200, height: 630, alt: "Carte des prix au m² à Marseille dans Conforva" }] },
  twitter: { card: "summary_large_image" },
};

const FICHE = [
  ["Propriétaire", "Nom et SIREN de la société, de la SCI ou de l'organisme propriétaire, avec les entreprises installées à l'adresse. Le nom des particuliers n'est pas public et n'apparaît pas."],
  ["Prix de vente (DVF)", "Ventes enregistrées sur la parcelle et dans le quartier depuis cinq ans, avec le prix au m²."],
  ["Urbanisme", "Zone du PLU, permis de construire accordés à proximité, surface de terrain non bâtie."],
  ["Bâtiment et DPE", "Année de construction, nombre de logements, classe énergie."],
  ["Risques", "Inondation, retrait-gonflement des argiles, mouvements de terrain, radon."],
  ["Probabilité de vente", "Un score de 0 à 100, avec les critères qui l'expliquent. C'est une estimation pour classer vos prospects."],
] as const;

const METIERS = [
  ["Agents immobiliers et mandataires", "Repérez les maisons sans vente depuis cinq ans, les passoires thermiques et les biens les plus susceptibles d'être vendus sur votre secteur."],
  ["Marchands de biens", "Trouvez des terrains à diviser, des immeubles en monopropriété et des logements classés F ou G à rénover."],
  ["Promoteurs et lotisseurs", "Recherchez du foncier constructible, des dents creuses et des parcelles voisines à regrouper."],
  ["Immobilier d'entreprise", "Identifiez les bureaux, commerces et entrepôts, leurs sociétés propriétaires et leurs occupants."],
] as const;

const OUTILS = [
  ["Recherche foncière", [
    "Recherche par commune, zone dessinée ou temps de trajet",
    "Filtres sur la surface, le DPE, la zone PLU, le propriétaire et la date de vente",
    "Terrains divisibles, dents creuses et monopropriétés",
    "Regroupement de parcelles voisines",
  ]],
  ["Carte et données", [
    "Prix au m², DPE et âge des bâtiments",
    "PLU et permis de construire récents",
    "Réseau électrique et capacité disponible",
    "Zones protégées et zones humides",
  ]],
  ["Prospection et suivi", [
    "Courriers aux propriétaires en PDF, avec gestion des refus de contact",
    "CRM : contacts, notes et relances",
    "Étude de marché d'une commune en PDF",
    "Export Excel et CSV jusqu'à 100\u00a0000 lignes",
  ]],
] as const;

/** Données structurées : le logiciel avec ses vrais prix, et les questions affichées plus bas. */
const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "SoftwareApplication", name: "Conforva", applicationCategory: "BusinessApplication", operatingSystem: "Web", inLanguage: "fr", description: DESCRIPTION, url: process.env.NEXT_PUBLIC_SITE_URL, offers: OFFRES.map((o) => ({ "@type": "Offer", name: o.nom, price: o.prix, priceCurrency: "EUR" })) },
    { "@type": "FAQPage", mainEntity: FAQ.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) },
  ],
};

const TITRE = "titre text-4xl font-bold leading-[1.08] lg:text-5xl lg:leading-[1.05]";

export default async function Accueil() {
  const etudesOuvertes = iaPrete();
  const connecte = Boolean(await getUser().catch(() => null));
  const cta = (variant: "default" | "vif") => connecte ? (
    <Button asChild variant={variant} size="lg"><Link href="/carte">Ouvrir la carte</Link></Button>
  ) : (
    <Button asChild variant={variant} size="lg"><Link href="/inscription">Essai gratuit {ESSAI_JOURS} jours</Link></Button>
  );
  return (
    <div className={titre.variable}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, "\\u003c") }} />
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
        <Logo />
        <nav className="flex items-center gap-1" aria-label="Principal">
          <Button asChild variant="ghost" className="hidden sm:inline-flex"><a href="#claude">Claude</a></Button>
          <Button asChild variant="ghost" className="hidden sm:inline-flex"><a href="#etudes">Étude de faisabilité</a></Button>
          <Button asChild variant="ghost"><a href="#tarifs">Tarifs</a></Button>
          {!connecte && <Button asChild variant="ghost"><Link href="/login">Se connecter</Link></Button>}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-14 lg:pb-24 lg:pt-10">
          <div>
            <h1 className="titre text-4xl font-extrabold leading-[1.02] sm:text-5xl lg:text-6xl">Logiciel de prospection immobilière et foncière</h1>
            <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-muted-foreground">
              Cadastre, ventes DVF, DPE, PLU et sociétés propriétaires réunis sur une carte de France. Filtrez les parcelles selon vos critères, contactez les propriétaires et suivez vos dossiers.
            </p>
            <div className="mt-8">{cta("default")}</div>
          </div>
          <Plan />
        </section>

        <section id="claude" className="scroll-mt-4 bg-[#0f3d2e] text-white">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className={`${TITRE} max-w-[24ch]`}>Connectez Claude à vos données immobilières</h2>
            <p className="mb-10 mt-4 max-w-[60ch] text-lg leading-relaxed text-white/80">
              Si vous utilisez déjà Claude, l&apos;assistant d&apos;Anthropic, reliez-le à Conforva. Il peut chercher des biens, sortir les prix d&apos;une commune et mettre à jour votre CRM à partir d&apos;une simple question.
            </p>
            <DemoClaude />
            <p className="mt-6 text-sm text-white/75">Exemples avec les données de décembre 2026. Fonction incluse dans les offres Pro et Ultime, à utiliser avec votre compte Claude.</p>
          </div>
        </section>

        <section id="etudes" className="scroll-mt-4 border-b">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className={`${TITRE} max-w-[24ch]`}>Étude de faisabilité d&apos;un terrain à partir du PLU</h2>
            <p className="mb-10 mt-4 max-w-[62ch] text-lg leading-relaxed text-muted-foreground">
              Sélectionnez une ou plusieurs parcelles. Conforva analyse le règlement du PLU et compare jusqu&apos;à trois projets de construction : plan de masse, volumes, surface de plancher, nombre de logements et stationnement. L&apos;étude se télécharge en PDF.
            </p>
            <DemoEtude />
            <p className="mt-6 max-w-[75ch] text-sm text-muted-foreground">
              Terrain et règlement réels : 18 rue Marivaux à Limoges, PLU publié au Géoportail de l&apos;urbanisme en décembre 2026. Étude préliminaire générée par IA, à faire vérifier par un architecte et par la mairie. {etudesOuvertes ? "Incluse dans l’offre Ultime." : "Bientôt disponible dans l’offre Ultime."}
            </p>
          </div>
        </section>

        <section className="border-b bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-20">
            <h2 className={TITRE}>Toutes les informations sur une parcelle cadastrale</h2>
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
          <h2 className={`${TITRE} max-w-[24ch]`}>Une carte immobilière de toute la France</h2>
          <figure className="mt-8">
            <Image src={carte} alt="Carte des prix immobiliers au m² à Marseille dans le logiciel Conforva, avec les filtres de recherche" sizes="(min-width: 1152px) 1112px, 100vw" className="w-full rounded-lg border shadow-sm" />
            <figcaption className="mt-2 text-sm text-muted-foreground">Prix au m² à Marseille par secteur. Tous les départements sont disponibles, y compris l&apos;outre-mer.</figcaption>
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

        <section className="border-t">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className={`${TITRE} max-w-[24ch]`}>Pour les professionnels de l&apos;immobilier</h2>
            <dl className="mt-8 grid gap-x-14 gap-y-7 sm:grid-cols-2">
              {METIERS.map(([m, d]) => (
                <div key={m}>
                  <dt className="titre text-2xl font-bold">{m}</dt>
                  <dd className="mt-2 max-w-[52ch] leading-relaxed text-muted-foreground">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="tarifs" className="scroll-mt-4 border-t bg-card">
          <div className="mx-auto max-w-6xl px-5 py-16 lg:py-20">
            <h2 className={TITRE}>Tarifs</h2>
            <p className="mt-4 max-w-[60ch] leading-relaxed text-muted-foreground">Abonnement mensuel sans engagement, avec {ESSAI_JOURS} jours d&apos;essai gratuit. Si vous annulez pendant l&apos;essai, rien n&apos;est prélevé.</p>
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

        <section className="border-t">
          <div className="mx-auto grid max-w-6xl gap-8 px-5 py-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14 lg:py-20">
            <h2 className={TITRE}>Questions fréquentes</h2>
            <div className="divide-y border-y">
              {FAQ.map(([q, r]) => (
                <details key={q} className="py-4">
                  <summary className="cursor-pointer font-semibold">{q}</summary>
                  <p className="mt-2 max-w-[62ch] leading-relaxed text-muted-foreground">{r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#0f3d2e] text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5 py-12">
            <h2 className="titre text-3xl font-bold lg:text-4xl">Essayez Conforva sur votre secteur</h2>
            {cta("vif")}
          </div>
        </section>
      </main>
      <PiedDePage />
    </div>
  );
}
