import { DessinSvg } from "@/components/faisabilite/DessinSvg";
import etude from "@/config/accueil/etude.json";
import type { Dessin } from "@/lib/faisabilite/dessin";
import { Onglets } from "./Onglets";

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
  return <Onglets legende={`Exemple sur un vrai terrain de ${etude.surface} m² à ${etude.commune}`} onglets={onglets} disposition="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,9fr)] lg:gap-10" />;
}
