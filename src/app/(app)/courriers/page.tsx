import type { Metadata } from "next";
import { CourriersApp } from "@/components/courriers/CourriersApp";
import { Reserve } from "@/components/offres/Reserve";
import { couvre } from "@/config/offres";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Courriers" };
export default async function Page() {
  const user = await getUser();
  if (!couvre(user?.plan, "avance")) return <Reserve min="avance" title="Courriers aux propriétaires">Générez vos courriers en PDF à partir de vos modèles, pour une parcelle ou une sélection. Les propriétaires qui ont refusé d&apos;être contactés sont exclus automatiquement.</Reserve>;
  return <CourriersApp />;
}
