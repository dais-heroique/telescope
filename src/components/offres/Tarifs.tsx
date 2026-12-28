import { Check } from "lucide-react";
import { OFFRES, type Offre } from "@/config/offres";

/** Les offres côte à côte ; `action` rend le bouton de chacune. */
export function Tarifs({ action, titre: T = "h3" }: { action: (o: Offre) => React.ReactNode; titre?: "h2" | "h3" }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
      {OFFRES.map((o) => {
        const pro = o.id === "pro";
        return (
          <section key={o.id} className={`flex flex-col rounded-xl p-5 ${pro ? "bg-[#0f3d2e] text-white dark:ring-1 dark:ring-vif/40" : "border bg-card"}`}>
            <T className="titre text-2xl font-bold">{o.nom}</T>
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="titre text-5xl font-extrabold tabular-nums">{o.prix} €</span>
              <span className={pro ? "text-white/75" : "text-muted-foreground"}>par mois</span>
            </p>
            <p className={`mt-3 ${pro ? "text-white/80" : "text-muted-foreground"}`}>{o.pour}</p>
            <ul className="mb-7 mt-5 space-y-2.5">
              {o.contenu.map((c) => (
                <li key={c} className="flex gap-2.5 leading-snug">
                  <Check aria-hidden className={`mt-0.5 size-4 shrink-0 ${pro ? "text-vif" : "text-beacon"}`} />
                  {c}
                </li>
              ))}
            </ul>
            <div className="mt-auto">{action(o)}</div>
          </section>
        );
      })}
    </div>
  );
}
