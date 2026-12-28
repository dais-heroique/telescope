import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Rapport } from "@/components/faisabilite/Rapport";
import { couvre } from "@/config/offres";
import { getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Étude de faisabilité" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!couvre((await getUser())?.plan, "ultime")) redirect("/faisabilite");
  return <Rapport id={(await params).id} />;
}
