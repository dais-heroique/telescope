import { useEffect, useState } from "react";
import { avis } from "./avis";

/** La valeur, une fois qu'elle n'a plus bougé pendant `ms`. */
export function useDebounced<T>(value: T, ms = 200): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Action d'un bouton : une seule à la fois, et un échec s'affiche au lieu de passer inaperçu. */
export function useAction() {
  const [enCours, setEnCours] = useState<string | null>(null);
  const lancer = async (nom: string, action: () => Promise<unknown>, fait?: string) => {
    if (enCours) return;
    setEnCours(nom);
    try {
      await action();
      if (fait) avis(fait, true);
    } catch (e) {
      avis((e as Error).message);
    } finally {
      setEnCours(null);
    }
  };
  return { enCours, lancer };
}
