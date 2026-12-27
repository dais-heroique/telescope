import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";

/** Le middleware vérifie la signature de la session ; ici, que le compte existe toujours et que la session n'a pas été annulée. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser().catch(() => undefined); // base indisponible : la carte reste consultable
  if (user === null) redirect("/login");
  return children;
}
