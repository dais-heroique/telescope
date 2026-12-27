import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/forms";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Créer un compte" };
type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

export default async function Page({ searchParams }: P) {
  return <div className={titre.variable}><RegisterForm next={one((await searchParams).next)} /></div>;
}
