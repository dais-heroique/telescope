import type { Metadata } from "next";
import { VerifyEmail } from "@/components/auth/forms";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Confirmation de l'adresse", robots: { index: false }, referrer: "no-referrer" };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function Page({ searchParams }: P) {
  return <div className={titre.variable}><VerifyEmail token={one((await searchParams).token)} /></div>;
}
