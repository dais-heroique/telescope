"use client";

import { createContext, useContext } from "react";
import type { Plan } from "@/config/offres";

const Offre = createContext<Plan>("essentiel");
export function OffreProvider({ value, children }: { value: Plan; children: React.ReactNode }) {
  return <Offre.Provider value={value}>{children}</Offre.Provider>;
}
/** Offre de la personne connectée. Sert à l'affichage ; le serveur vérifie de son côté. */
export const useOffre = () => useContext(Offre);
