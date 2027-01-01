const PERMIS = /[\u0009\u000a\u0020-\u007e\u00a0-\u00ff\u0152\u0153\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u20ac]/;

/**
 * Helvetica, la police des PDF, n'a pas tous les caractères (l'espace fine des nombres, par exemple) : ceux qui manquent sont remplacés par
 * le plus proche, « ś » devenant « s », ou retirés.
 */
export const net = (s: string): string =>
  [...s.replace(/[\u202f\u2009\u2002-\u2008]/g, "\u00a0").replace(/≥/g, "au moins ").replace(/≤/g, "au plus ").replace(/→/g, ":").replace(/≈/g, "environ ").replace(/\u2011/g, "-").replace(/•/g, "–")]
    .map((c) => (PERMIS.test(c) ? c : [...c.normalize("NFD")].filter((x) => PERMIS.test(x)).join("")))
    .join("");
