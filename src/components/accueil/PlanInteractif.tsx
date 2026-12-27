"use client";

import { useState } from "react";

export interface Critere { id: string; label: string; n: number }

/** Choix d'un critère : les parcelles concernées s'allument sur le plan (rendu côté serveur, passé en enfant). */
export function PlanInteractif({ criteres, total, children }: { criteres: Critere[]; total: number; children: React.ReactNode }) {
  const [k, setK] = useState(criteres[0]!.id);
  const actif = criteres.find((c) => c.id === k)!;
  return (
    <div className="plan" data-k={k}>
      <fieldset className="mb-3">
        <legend className="mb-2 text-sm text-muted-foreground">Essayez sur un vrai quartier d&apos;Annecy</legend>
        <div className="flex flex-wrap gap-1.5">
          {criteres.map((c) => (
            <label key={c.id} className="cursor-pointer rounded-md border bg-card px-3 py-1.5 text-sm transition-colors hover:border-beacon has-checked:border-beacon has-checked:bg-beacon has-checked:text-beacon-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2">
              <input type="radio" name="critere" value={c.id} checked={k === c.id} onChange={() => setK(c.id)} className="sr-only" />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="relative overflow-hidden rounded-lg border bg-card">
        {children}
        <p aria-live="polite" className="absolute bottom-3 left-3 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground shadow-md">
          <strong className="tabular-nums">{actif.n}</strong> parcelles sur {total}
        </p>
      </div>
    </div>
  );
}
