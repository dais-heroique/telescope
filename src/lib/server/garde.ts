import { NextResponse } from "next/server";
import { couvre, offre, type Plan } from "@/config/offres";
import { getUser } from "./auth";

export const offreRequise = (min: Plan) => NextResponse.json({ error: min !== "essentiel" ? `Cette fonction fait partie de l'offre ${offre(min).nom}.` : "Choisissez une offre pour accéder à cette page.", offre: min }, { status: 402 });

/**
 * À appeler au début des routes de données : réponse de refus, ou `null` si la personne a l'offre demandée.
 * Base des comptes injoignable : la carte reste consultable (le middleware a déjà vérifié la signature de la session).
 */
export async function garde(min: Plan = "essentiel"): Promise<NextResponse | null> {
  try {
    const user = await getUser();
    if (!user) return NextResponse.json({ error: "non authentifié" }, { status: 401 });
    return couvre(user.plan, min) ? null : offreRequise(min);
  } catch (e) {
    console.error("[garde]", e instanceof Error ? e.message : e);
    return min === "essentiel" ? null : NextResponse.json({ error: "Service momentanément indisponible, réessayez." }, { status: 503 });
  }
}
