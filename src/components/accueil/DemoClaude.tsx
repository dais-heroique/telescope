import { DpeChip } from "@/components/parcelle/DpeChip";
import { Onglets } from "./Onglets";

/** Résultats réels du connecteur sur Annecy et Thonon-les-Bains (décembre 2026), sans adresse ni nom de propriétaire. */
const IMMEUBLES = [
  ["Société par actions", "518 m²", "5 logements", "1960", "G", 76],
  ["Société civile immobilière", "801 m²", "3 logements", "1910", "F", 68],
  ["Société civile immobilière", "1 603 m²", "10 logements", "1975", "E", 64],
] as const;
const PRIX = [["2021", "3 195 €", "3 944 €"], ["2023", "3 474 €", "4 038 €"], ["2025", "3 542 €", "4 524 €"]] as const;

function Echange({ question, children }: { question: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl lg:h-full bg-card p-4 text-foreground sm:p-6">
      <p className="ml-auto w-fit max-w-[52ch] rounded-lg bg-secondary px-4 py-2.5 leading-relaxed">{question}</p>
      <div className="mt-5 leading-relaxed">{children}</div>
    </div>
  );
}

const EXEMPLES = [
  {
    id: "biens", titre: "Recherche d'immeubles",
    contenu: (
      <Echange question="Trouve-moi à Annecy les immeubles qui appartiennent à une seule société, avec au moins un logement classé F ou G.">
        <p>7 immeubles correspondent. Voici trois d&apos;entre eux, avec leur score de probabilité de vente sur 100 :</p>
        <ul className="mt-4 divide-y border-y">
          {IMMEUBLES.map(([qui, terrain, logements, annee, dpe, note]) => (
            <li key={terrain} className="flex items-center gap-4 py-3">
              <span className="titre w-9 shrink-0 text-2xl font-bold tabular-nums">{note}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{logements}, construit vers {annee}</span>
                <span className="block text-sm text-muted-foreground">{qui}, terrain de {terrain}</span>
              </span>
              <DpeChip label={dpe} />
            </li>
          ))}
        </ul>
        <p className="mt-4">Voulez-vous que je les ajoute à votre CRM ?</p>
      </Echange>
    ),
  },
  {
    id: "marche", titre: "Prix du marché",
    contenu: (
      <Echange question="Comment évoluent les prix à Thonon-les-Bains ?">
        <p>Les prix sont en hausse. Prix médians au m² d&apos;après les ventes DVF :</p>
        <table className="mt-4 w-full border-y text-left tabular-nums">
          <thead className="text-sm text-muted-foreground"><tr><th className="py-2 font-normal">Année</th><th className="py-2 text-right font-normal">Appartements</th><th className="py-2 text-right font-normal">Maisons</th></tr></thead>
          <tbody className="divide-y border-t">{PRIX.map(([a, b, c]) => <tr key={a}><td className="py-2.5">{a}</td><td className="py-2.5 text-right font-medium">{b}</td><td className="py-2.5 text-right font-medium">{c}</td></tr>)}</tbody>
        </table>
        <p className="mt-4">Entre 2021 et 2025, la hausse est d&apos;environ 11 % pour les appartements et 15 % pour les maisons.</p>
      </Echange>
    ),
  },
  {
    id: "suivi", titre: "Suivi des dossiers",
    contenu: (
      <Echange question="Ajoute le premier immeuble à mon CRM, avec une note et un rappel lundi.">
        <p>C&apos;est fait :</p>
        <ul className="mt-4 divide-y border-y">
          <li className="py-3"><span className="block font-medium">Bien ajouté</span><span className="text-sm text-muted-foreground">Étape « À prospecter »</span></li>
          <li className="py-3"><span className="block font-medium">Note enregistrée</span><span className="text-sm text-muted-foreground">5 logements, un seul propriétaire, étiquette G.</span></li>
          <li className="py-3"><span className="block font-medium">Rappel créé</span><span className="text-sm text-muted-foreground">Lundi, contacter le propriétaire.</span></li>
        </ul>
      </Echange>
    ),
  },
];

export function DemoClaude() {
  return <Onglets sombre legende="Exemples de demandes" onglets={EXEMPLES} disposition="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,7fr)] lg:gap-10" />;
}
