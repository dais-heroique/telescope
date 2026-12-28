"use client";

import { createContext, useContext } from "react";
import type { Plan } from "@/config/offres";

/** Offre et départements de la personne connectée (`deps` à `null` : toute la France). Sert à l'affichage ; le serveur vérifie de son côté. */
export interface Acces { plan: Plan; deps: string[] | null; cle: string }

const Contexte = createContext<Acces>({ plan: "essentiel", deps: null, cle: "" });
export function OffreProvider({ value, children }: { value: Acces; children: React.ReactNode }) {
  return <Contexte.Provider value={value}>{children}</Contexte.Provider>;
}
export const useAcces = () => useContext(Contexte);
export const useOffre = () => useAcces().plan;
