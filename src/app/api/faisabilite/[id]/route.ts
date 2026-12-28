import { notFound, route } from "@/lib/server/api";
import { lireEtude, supprimer } from "@/lib/server/faisabilite";

export const runtime = "nodejs";

export const GET = route<{ id: string }>({ plan: "ultime" }, async ({ user, params }) => (await lireEtude(user.id, params.id)) ?? notFound());
export const DELETE = route<{ id: string }>({ plan: "ultime" }, async ({ user, params }) => void (await supprimer(user.id, params.id)));
