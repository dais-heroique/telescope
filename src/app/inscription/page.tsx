import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { RegisterForm } from "@/components/auth/forms";
import { safeNext } from "@/lib/auth/rules";
import { getUser } from "@/lib/server/auth";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Créer un compte", description: "Créez votre compte Conforva et essayez gratuitement le logiciel de prospection immobilière et foncière.", alternates: { canonical: "/inscription" } };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function Page({ searchParams }: P) {
  const next = one((await searchParams).next);
  if (await getUser().catch(() => null)) redirect(safeNext(next));
  return <div className={titre.variable}><RegisterForm next={next} /></div>;
}
