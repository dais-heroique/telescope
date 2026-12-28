import emprises from "./departements.json";
import noms from "./noms-departements.json";

type BBox = [number, number, number, number];

/** Département d'une commune (code INSEE) ou d'une parcelle (identifiant cadastral). */
export const depOf = (insee: string) => (insee.startsWith("97") ? insee.slice(0, 3) : insee.slice(0, 2));

/** Départements couverts, dans l'ordre officiel (01, 02, … 2A, 2B, … 976). */
export const DEPARTEMENTS = Object.entries(noms as Record<string, string>)
  .map(([code, nom]) => ({ code, nom }))
  .sort((a, b) => (a.code.length - b.code.length) || (a.code < b.code ? -1 : 1));

export const nomDep = (code: string) => (noms as Record<string, string>)[code] ?? `Département ${code}`;
export const isDep = (code: string) => code in noms;
export const empriseDep = (code: string) => (emprises as unknown as Record<string, BBox>)[code];
