import http from "node:http";

/**
 * Imite l'API Claude pour les tests : lit le règlement reçu, en cite une vraie phrase et une inventée, et propose trois projets.
 *   node e2e/faux-claude.mjs 4243   →   ANTHROPIC_BASE_URL=http://localhost:4243 ANTHROPIC_API_KEY=x
 */
export function fauxClaude(port = 0) {
  const etat = { demandes: [], fin: "end_turn", statut: 200 };
  const s = http.createServer(async (req, res) => {
    let b = "";
    for await (const c of req) b += c;
    const q = JSON.parse(b);
    etat.demandes.push(q);
    if (etat.statut !== 200) return res.writeHead(etat.statut, { "Content-Type": "application/json" }).end(JSON.stringify({ type: "error", error: { type: "api_error", message: "panne" } }));
    const reg = q.messages[0].content[0].text;
    const page = [...reg.matchAll(/\[PAGE (\d+)\]\n([^[]*)/g)].find((m) => /hauteur|emprise/i.test(m[2]) && m[2].trim().length > 200);
    const phrase = page?.[2].replace(/\s+/g, " ").match(/[^.]*(?:hauteur|emprise)[^.]{20,}/i)?.[0].trim().split(" ").slice(0, 20).join(" ");
    const r = (theme, mesure, valeur, vraie = true) => ({ theme, regle: `Règle d'essai pour : ${theme.toLowerCase()}.`, article: "Article 9", page: page ? Number(page[1]) : null, citation: vraie ? (phrase ?? null) : "Cette phrase inventée ne figure pas dans le règlement.", mesure, valeur });
    const projet = (nom, type, niveaux, part) => ({ nom, idee: "Un projet d'essai, simple et adapté à la forme du terrain.", type, niveaux, part_emprise_pct: part, taille_logement_m2: type === "maisons" ? 95 : 62, part_activite_pct: type === "mixte" ? 25 : 0, atouts: ["Bonne orientation", "Accès facile depuis la rue"], limites: ["Vues à étudier avec les voisins"] });
    const json = JSON.stringify({
      constructible: "sous_conditions", avis: "Le terrain peut accueillir un projet, à condition de respecter les reculs et la hauteur.",
      regles: page ? [r("Emprise au sol", "emprise_max_pct", 45), r("Hauteur", "hauteur_max_m", 12), r("Recul sur rue", "recul_voie_m", 0), r("Recul sur les voisins", "recul_limites_m", 3, false), r("Stationnement", "stationnement_par_logement", 1), r("Destinations", "aucune", null)] : [],
      contraintes: [{ sujet: "Monument historique", effet: "L'architecte des Bâtiments de France donne son avis.", importance: "forte" }],
      scenarios: [projet("Prudent", "maisons", 2, 60), projet("Équilibré", "collectif", 3, 80), projet("Ambitieux", "mixte", 9, 100)],
      a_verifier: [{ point: "La hauteur exacte au plan graphique.", aupres_de: "Service urbanisme de la mairie" }],
    });
    res.writeHead(200, { "Content-Type": "text/event-stream" });
    const ev = (type, d) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    ev("message_start", { message: { id: "msg_1", type: "message", role: "assistant", model: q.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 100, output_tokens: 1 } } });
    ev("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
    for (let i = 0; i < json.length; i += 400) ev("content_block_delta", { index: 0, delta: { type: "text_delta", text: json.slice(i, i + 400) } });
    ev("content_block_stop", { index: 0 });
    ev("message_delta", { delta: { stop_reason: etat.fin, stop_sequence: null }, usage: { output_tokens: 900 } });
    ev("message_stop", {});
    res.end();
  });
  return new Promise((ok) => s.listen(port, () => ok({ url: `http://localhost:${s.address().port}`, etat, fermer: () => s.close() })));
}
if (process.argv[1]?.endsWith("faux-claude.mjs")) console.log((await fauxClaude(Number(process.argv[2] ?? 4243))).url);
