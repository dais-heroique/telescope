import { Download } from "lucide-react";
import { DessinSvg } from "@/components/faisabilite/DessinSvg";
import { Button } from "@/components/ui/button";
import etude from "@/config/accueil/etude.json";
import type { Dessin } from "@/lib/faisabilite/dessin";
import { Onglets } from "./Onglets";

const PDF = "/accueil/etude-faisabilite-limoges.pdf";

export function DemoEtude() {
  const onglets = etude.projets.map((p) => ({
    id: p.nom,
    titre: (
      <>
        <span className="block font-semibold">{p.nom}</span>
        <span className="block text-sm opacity-80">{p.logements} {p.maisons ? "maisons" : "logements"}</span>
      </>
    ),
    contenu: (
      <div className="grid items-start gap-5 sm:grid-cols-2">
        <div className="grid gap-5">
          <DessinSvg d={p.plan as unknown as Dessin} titre={`${p.nom} : plan du projet sur le terrain`} />
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            {p.chiffres.map(([k, v]) => <div key={k}><dt className="text-sm text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}
          </dl>
        </div>
        <DessinSvg d={p.volumes as unknown as Dessin} titre={`${p.nom} : volumes du projet parmi les bâtiments voisins`} />
      </div>
    ),
  }));
  return (
    <>
      <Onglets legende={`Terrain de ${etude.surface.toLocaleString("fr-FR")} m² à ${etude.commune}, zone ${etude.zone} du PLU`} onglets={onglets} disposition="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,9fr)] lg:gap-10" />
      <h3 className="titre mt-12 text-2xl font-bold">Les règles du PLU, avec la page à relire</h3>
      <dl className="mt-3 grid border-t md:grid-cols-2 md:gap-x-10">
        {etude.regles.map((r) => (
          <div key={r.theme} className="border-b py-4">
            <dt className="flex items-baseline justify-between gap-4"><span className="font-semibold">{r.theme}</span><span className="shrink-0 text-sm text-muted-foreground">Article {r.article.replace("Article ", "")}, page {r.page}</span></dt>
            <dd className="mt-1 leading-relaxed">{r.regle}<span className="mt-1 block text-sm text-muted-foreground">« {r.citation} »</span></dd>
          </div>
        ))}
      </dl>
      <Button asChild size="lg" className="mt-8"><a href={PDF} download><Download aria-hidden />Télécharger l&apos;étude complète (PDF)</a></Button>
    </>
  );
}
