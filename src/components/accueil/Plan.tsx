import plan from "@/config/accueil/plan.json";
import { PlanInteractif, type Critere } from "./PlanInteractif";

const CRITERES = [
  { id: "a", bit: 1, label: "Maisons sur plus de 1 000 m²" },
  { id: "b", bit: 2, label: "Terrains sans bâtiment" },
  { id: "c", bit: 4, label: "Maisons classées F ou G" },
  { id: "d", bit: 8, label: "Détenues par une société" },
  { id: "e", bit: 16, label: "Vendues ces cinq dernières années" },
];
const parcelles = plan.parcelles as [string, number][];

/** L'allumage balaie le plan comme un phare, depuis le coin bas gauche : le délai suit l'angle de la parcelle. */
function delai(d: string) {
  const [, x = "0", y = "0"] = /^M(-?[\d.]+) (-?[\d.]+)/.exec(d) ?? [];
  return Math.round((Math.atan2(plan.h - Number(y) + 20, Number(x) + 20) / (Math.PI / 2)) * 480);
}

export function Plan() {
  const criteres: Critere[] = CRITERES.map((c) => ({ id: c.id, label: c.label, n: parcelles.filter((p) => p[1] & c.bit).length }));
  return (
    <PlanInteractif criteres={criteres} total={parcelles.length}>
      <svg viewBox={`0 0 ${plan.w} ${plan.h}`} className="block w-full" role="img" aria-label="Plan cadastral d'un quartier d'Annecy : les parcelles qui correspondent au critère choisi sont colorées.">
        <path d={parcelles.filter((p) => !p[1]).map((p) => p[0]).join("")} className="parcelle" />
        {parcelles.filter((p) => p[1]).map(([d, f], i) => (
          <path key={i} d={d} className={`parcelle ${CRITERES.filter((c) => f & c.bit).map((c) => `k-${c.id}`).join(" ")}`} style={{ transitionDelay: `${delai(d)}ms` }} />
        ))}
        <path d={plan.bati} className="bati" />
      </svg>
    </PlanInteractif>
  );
}
