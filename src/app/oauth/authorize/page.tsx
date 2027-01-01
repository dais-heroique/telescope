import { couvre } from "@/config/offres";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthorizeForm } from "@/components/auth/forms";
import { ACCESS_USER, getUser } from "@/lib/server/auth";
import { titre } from "../../fonts";

export const metadata: Metadata = { title: "Connecter Claude", robots: { index: false } };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);
const KEYS = ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state"];

export default async function Page({ searchParams }: P) {
  const sp = await searchParams;
  const params = Object.fromEntries(KEYS.map((k) => [k, one(sp[k]) ?? undefined]));
  const user = await getUser();
  if (!user) {
    const qs = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => Boolean(e[1])));
    redirect(`/login?next=${encodeURIComponent(`/oauth/authorize?${qs}`)}`);
  }
  const site = params.client_id && params.code_challenge && params.redirect_uri && URL.canParse(params.redirect_uri) ? new URL(params.redirect_uri).hostname : null;
  return <div className={titre.variable}><AuthorizeForm pro={couvre(user.plan, "pro")} params={params} site={site} compte={user.id === ACCESS_USER ? "le code d'accès" : user.email} /></div>;
}
