import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/forms";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Se connecter", robots: { index: false } };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function Page({ searchParams }: P) {
  const sp = await searchParams;
  return <div className={titre.variable}><LoginForm next={one(sp.next)} notice={sp.supprime ? "Votre compte et ses données ont été supprimés." : undefined} /></div>;
}
