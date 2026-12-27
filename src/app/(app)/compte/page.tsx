import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { titre } from "@/app/fonts";
import { Compte } from "@/components/auth/Compte";
import { ACCESS_USER, getUser } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Mon compte" };

export default async function Page() {
  const user = await getUser();
  if (!user) redirect("/login");
  return <div className={titre.variable}><Compte email={user.email} name={user.name} partage={user.id === ACCESS_USER} /></div>;
}
