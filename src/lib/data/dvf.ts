/** Départements absents du fichier des ventes de l'État : le livre foncier y remplace la publicité foncière (Alsace, Moselle), ou rien n'est publié (Mayotte). */
export const SANS_VENTES = new Set(["57", "67", "68", "976"]);

/**
 * Début des ventes publiées, « juillet 2021 » par exemple. L'État publie toujours cinq ans : la période avance à janvier en avril et à juillet
 * en octobre. Au jour de la bascule, nos données peuvent encore remonter un peu plus loin : la phrase « depuis … » reste donc vraie.
 */
export function debutVentes(d = new Date()): string {
  const m = d.getMonth() + 1, a = d.getFullYear();
  if (m >= 10) return `juillet ${a - 5}`;
  return m >= 4 ? `janvier ${a - 5}` : `juillet ${a - 6}`;
}
