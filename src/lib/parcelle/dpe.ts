import type { DpeEntry } from "./types";

/**
 * DPE qui comptent pour juger un logement : moins de dix ans, et pas remplacés. Une maison rénovée garde son ancien DPE dans la base ; il ne
 * compte plus dès qu'un plus récent existe pour la même maison (même adresse, surface à 10 % près). En immeuble, deux appartements identiques
 * ne se distinguent pas : tous comptent. Même règle à l'import (scripts/ingest/features.ts).
 */
export function marquerRemplaces(entries: DpeEntry[]): DpeEntry[] {
  const rang = (e: DpeEntry) => `${e.date ?? ""}|${e.numero}`;
  return entries.map((e) => ({
    ...e,
    remplace:
      e.type === "maison" && e.surface !== null &&
      entries.some((p) => p.type === "maison" && p.lieu === e.lieu && rang(p) > rang(e) && p.surface !== null && Math.abs(p.surface - e.surface!) <= 0.1 * e.surface!),
  }));
}

export const dpeValables = (entries: DpeEntry[], jour = new Date().toISOString().slice(0, 10)) =>
  entries.filter((e) => e.kind !== "tertiaire" && !e.remplace && (!e.validiteFin || e.validiteFin >= jour));
