import { create } from "zustand";

/** Message bref affiché en bas de l'écran : une action refusée, ou faite. */
export const useAvis = create<{ texte: string; ok: boolean; n: number }>(() => ({ texte: "", ok: false, n: 0 }));
export const avis = (texte: string, ok = false) => useAvis.setState((s) => ({ texte, ok, n: s.n + 1 }));
