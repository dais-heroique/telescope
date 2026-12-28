import type { Metadata } from "next";
import { EtudesApp } from "@/components/etudes/EtudesApp";
import { Reserve } from "@/components/offres/Reserve";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Études de zone" };
export default async function Page() {
  const user = await getUser();
  if (user?.plan !== "pro") return <Reserve title="Études de zone">Les prix, les ventes, les permis récents et la durée de détention d&apos;une commune ou d&apos;une zone que vous dessinez, réunis dans un PDF à votre nom.</Reserve>;
  return <EtudesApp />;
}
