import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/forms";
import { safeNext } from "@/lib/auth/rules";
import { getUser } from "@/lib/server/auth";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Se connecter", robots: { index: false } };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function Page({ searchParams }: P) {
  const sp = await searchParams;
  if (await getUser().catch(() => null)) redirect(safeNext(one(sp.next)));
  return <div className={titre.variable}><LoginForm next={one(sp.next)} notice={sp.supprime ? "Votre compte et ses données ont été supprimés." : undefined} /></div>;
}
