import { createServer } from "node:http";

/**
 * Imitation minimale de Stripe pour les tests : STRIPE_API_URL pointe dessus, aucun argent ne circule.
 * `node e2e/faux-stripe.mjs 4242` le lance seul ; les tests unitaires l'importent.
 */
export function fauxStripe(port = 0) {
  const etat = { clients: new Map(), abos: new Map(), pages: new Map(), appels: [], panne: false, n: 0, tarifs: new Map() };
  const prix = (id) => etat.tarifs.get(id);
  const abo = (customer, price, essai) => {
    const id = `sub_${++etat.n}`;
    etat.abos.set(id, { id, customer, status: essai ? "trialing" : "active", cancel_at_period_end: false, current_period_end: 1900000000, items: { data: [{ id: `si_${etat.n}`, price: prix(price) }] } });
  };
  const absent = [404, { error: { code: "resource_missing", message: "absent" } }];

  function api(method, path, q) {
    if (etat.panne) return [500, { error: { message: "panne" } }];
    const [a, id, act] = path.split("/");
    if (path === "prices" && method === "GET") {
      const cles = [...q].filter(([k]) => k.startsWith("lookup_keys")).map(([, v]) => v);
      return [200, { data: [...etat.tarifs.values()].filter((p) => cles.includes(p.lookup_key)) }];
    }
    if (path === "prices") {
      const cle = q.get("lookup_key");
      if ([...etat.tarifs.values()].some((p) => p.lookup_key === cle)) return [400, { error: { message: "clé déjà prise" } }];
      const p = { id: `price_${q.get("metadata[offre]")}`, livemode: false, lookup_key: cle, unit_amount: Number(q.get("unit_amount")), currency: q.get("currency"), metadata: { offre: q.get("metadata[offre]") }, product: { id: `prod_${cle}`, name: q.get("product_data[name]") } };
      etat.tarifs.set(p.id, p);
      return [200, p];
    }
    if (a === "customers") {
      const c = { id: `cus_${++etat.n}`, email: q.get("email") };
      etat.clients.set(c.id, c);
      return [200, c];
    }
    if (a === "subscriptions" && method === "GET") return [200, { data: [...etat.abos.values()].filter((s) => s.customer === q.get("customer")) }];
    if (a === "subscriptions" && method === "DELETE") return (etat.abos.get(id).status = "canceled"), [200, etat.abos.get(id)];
    if (path === "billing_portal/configurations") return [200, { id: "bpc_1" }];
    if (path === "billing_portal/sessions") {
      const pid = `bps_${++etat.n}`;
      etat.pages.set(pid, { type: "portail", status: "open", customer: q.get("customer"), retour: q.get("return_url"), sub: q.get("flow_data[subscription_update_confirm][subscription]"), prix: q.get("flow_data[subscription_update_confirm][items][0][price]") });
      return [200, { url: `${base()}/page/${pid}` }];
    }
    if (path === "checkout/sessions" && method === "GET") return [200, { data: [...etat.pages].filter(([, p]) => p.type === "paiement" && p.status === "open" && p.customer === q.get("customer")).map(([pid]) => ({ id: pid })) }];
    if (path.endsWith("/expire")) return (etat.pages.get(act).status = "expired"), [200, {}];
    if (path === "checkout/sessions") {
      if (!etat.clients.has(q.get("customer"))) return absent;
      const pid = `cs_${++etat.n}`;
      etat.pages.set(pid, { type: "paiement", status: "open", customer: q.get("customer"), prix: q.get("line_items[0][price]"), essai: q.get("subscription_data[trial_period_days]"), retour: q.get("success_url") });
      return [200, { id: pid, url: `${base()}/page/${pid}` }];
    }
    return absent;
  }

  /** La personne valide la page Stripe. */
  const valider = (pid) => {
    const p = etat.pages.get(pid);
    if (p.status !== "open") return null;
    if (p.type === "paiement") abo(p.customer, p.prix, p.essai);
    else if (p.sub) etat.abos.get(p.sub).items.data[0].price = prix(p.prix);
    p.status = "complete";
    return p.retour;
  };

  const srv = createServer(async (req, res) => {
    const u = new URL(req.url, "http://x");
    let body = "";
    for await (const c of req) body += c;
    if (u.pathname.startsWith("/page/")) {
      const pid = u.pathname.split("/")[2];
      if (req.method === "POST") {
        const retour = valider(pid);
        return res.writeHead(retour ? 303 : 410, retour ? { Location: retour } : {}).end();
      }
      const p = etat.pages.get(pid);
      return res.writeHead(200, { "Content-Type": "text/html" }).end(`<h1>Faux Stripe</h1><p>${p.prix ?? "gestion"}</p><p>essai ${p.essai ?? "aucun"}</p><form method="post"><button>Valider</button></form>`);
    }
    const q = new URLSearchParams(body || u.search);
    const path = u.pathname.replace("/v1/", "");
    etat.appels.push(`${req.method} ${path}`);
    const [s, j] = api(req.method, path, q);
    res.writeHead(s, { "Content-Type": "application/json" }).end(JSON.stringify(j));
  });
  const base = () => `http://localhost:${srv.address().port}`;
  return new Promise((ok) => srv.listen(port, () => ok({ url: base(), etat, valider, page: (url) => valider(url.split("/").pop()), fermer: () => srv.close() })));
}

if (process.argv[1]?.endsWith("faux-stripe.mjs")) console.log("faux Stripe", (await fauxStripe(Number(process.argv[2]) || 4242)).url);
