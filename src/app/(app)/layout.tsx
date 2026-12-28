import { redirect } from "next/navigation";
import { OffreProvider, type Acces } from "@/components/offres/contexte";
import { getUser } from "@/lib/server/auth";
import { cleTuiles } from "@/lib/server/zones";
import { titre } from "../fonts";

/** Le middleware vérifie la signature de la session ; ici, que le compte existe toujours, que la session n'a pas été annulée et qu'une offre est active. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser().catch(() => undefined); // base indisponible : la carte reste consultable
  if (user === null) redirect("/login");
  if (user && !user.plan) redirect("/abonnement");
  if (user?.deps && !user.deps.length) redirect("/departements");
  const acces: Acces = { plan: user?.plan ?? "pro", deps: user?.deps ?? null, cle: user ? cleTuiles(user.deps) : "" };
  return <OffreProvider value={acces}><div className={`${titre.variable} contents`}>{children}</div></OffreProvider>;
}
