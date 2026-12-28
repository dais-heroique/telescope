import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { titre } from "@/app/fonts";
import { Compte } from "@/components/auth/Compte";
import { abonnementDe } from "@/lib/server/abonnement";
import { ACCESS_USER, getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Mon compte" };

export default async function Page() {
  const user = await getUser();
  if (!user) redirect("/login");
  const partage = user.id === ACCESS_USER;
  const abo = partage ? null : await abonnementDe(user.id);
  return <div className={titre.variable}><Compte email={user.email} name={user.name} partage={partage} abo={abo?.plan ? { plan: abo.plan, fin: abo.period_end, arret: Boolean(abo.cancel_at_end), essai: abo.status === "trialing", impaye: abo.status === "past_due" } : null} /></div>;
}
