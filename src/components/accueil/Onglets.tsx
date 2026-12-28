"use client";

import { useId, useState } from "react";

export interface Onglet { id: string; titre: React.ReactNode; contenu: React.ReactNode }

/** Exemples à parcourir : un choix à la fois, contenus rendus côté serveur. `sombre` : sur fond vert foncé. */
export function Onglets({ legende, onglets, sombre = false, disposition }: { legende: string; onglets: Onglet[]; sombre?: boolean; disposition: string }) {
  const nom = useId();
  const [actif, setActif] = useState(onglets[0]!.id);
  const etat = sombre
    ? "border-white/25 text-white hover:border-white/60 has-checked:border-vif has-checked:bg-vif has-checked:text-[#0c1b14] has-focus-visible:ring-white"
    : "bg-card hover:border-beacon has-checked:border-beacon has-checked:bg-beacon has-checked:text-beacon-foreground has-focus-visible:ring-ring";
  return (
    <div className={disposition}>
      <fieldset className="min-w-0">
        <legend className={`mb-3 text-sm ${sombre ? "text-white/75" : "text-muted-foreground"}`}>{legende}</legend>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
          {onglets.map((o) => (
            <label key={o.id} className={`cursor-pointer rounded-lg border px-4 py-3 text-left leading-snug transition-colors has-focus-visible:ring-2 ${etat}`}>
              <input type="radio" name={nom} value={o.id} checked={actif === o.id} onChange={() => setActif(o.id)} className="sr-only" />
              {o.titre}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid min-w-0" aria-live="polite">
        {onglets.map((o) => (
          <div key={o.id} className={`col-start-1 row-start-1 min-w-0 transition-opacity duration-200 motion-reduce:transition-none ${actif === o.id ? "opacity-100" : "invisible opacity-0"}`}>{o.contenu}</div>
        ))}
      </div>
    </div>
  );
}
