import { NextResponse } from "next/server";
import { couvre, offre, type Plan } from "@/config/offres";
import { getUser, type User } from "./auth";
import { dansZone, HorsZone } from "./shards";

export const offreRequise = (min: Plan) => NextResponse.json({ error: min !== "essentiel" ? `Cette fonction fait partie de l'offre ${offre(min).nom}.` : "Choisissez une offre pour accéder à cette page.", offre: min }, { status: 402 });

/**
 * À appeler au début des routes de données : réponse de refus, ou `null` si la personne a l'offre demandée.
 * Base des comptes injoignable : la carte reste consultable (le middleware a déjà vérifié la signature de la session).
 */
export const garde = async (min: Plan = "essentiel"): Promise<NextResponse | null> => (await entree(min)).refus;

async function entree(min: Plan): Promise<{ refus: NextResponse | null; user: User | null }> {
  try {
    const user = await getUser();
    if (!user) return { refus: NextResponse.json({ error: "Votre session est terminée. Reconnectez-vous." }, { status: 401 }), user };
    return { refus: couvre(user.plan, min) ? null : offreRequise(min), user };
  } catch (e) {
    console.error("[garde]", e instanceof Error ? e.message : e);
    return { refus: min === "essentiel" ? null : NextResponse.json({ error: "Service momentanément indisponible, réessayez." }, { status: 503 }), user: null };
  }
}

export const refusZone = (e: HorsZone) => NextResponse.json({ error: e.message, horsZone: true }, { status: 403 });

/** Comme `garde`, puis exécute `fn` limitée aux départements de la personne. `user` est `null` si la base des comptes ne répond pas. */
export async function gardeZone(min: Plan, fn: (user: User | null) => Promise<Response>): Promise<Response> {
  const { refus, user } = await entree(min);
  if (refus) return refus;
  try {
    return await dansZone(user?.deps ?? null, () => fn(user));
  } catch (e) {
    if (e instanceof HorsZone) return refusZone(e);
    throw e;
  }
}
