import { expect, test } from "@playwright/test";

// Serveur lancé avec AUTH_SECRET, sans RESEND_API_KEY (compte ouvert sans confirmation par e-mail), et avec le faux Stripe :
//   node e2e/faux-stripe.mjs 4242
//   STRIPE_API_URL=http://localhost:4242 STRIPE_SECRET_KEY=sk_test_x
test("accueil → inscription → paiement → changement d'offre → mot de passe → suppression du compte", async ({ page }) => {
  const email = process.env.E2E_EMAIL ?? `essai-${Date.now()}@exemple.fr`;
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("prospection immobilière");
  await page.getByText("Terrains sans bâtiment").click();
  await expect(page.getByText("59 parcelles sur 485")).toBeVisible();
  await page.getByRole("link", { name: "Essai gratuit 7 jours" }).first().click();

  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("court");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Au moins 10 caractères.")).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill("trois chats bleus");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("**/abonnement"); // rien n'est accessible sans offre
  for (const p of ["/carte", "/crm", "/etudes", "/claude"]) {
    await page.goto(p);
    await expect(page).toHaveURL(/\/abonnement$/);
  }
  const statut = (method: "GET" | "POST", url: string, data = {}) => page.request.fetch(url, method === "GET" ? {} : { method, data }).then((r) => r.status());
  expect(await statut("GET", "/api/crm/leads")).toBe(402);
  expect(await statut("GET", "/api/tiles/parcelles/16/33900/23500.pbf")).toBe(402);
  expect(await statut("POST", "/api/search")).toBe(402);

  await page.getByRole("button", { name: "Essayer Essentiel 7 jours" }).click();
  await expect(page.getByText("essai 7")).toBeVisible();
  await expect(page.getByText("price_essentiel")).toBeVisible();
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("heading", { name: "Votre essai gratuit a commencé" })).toBeVisible();
  await page.goto("/carte");
  await expect(page).toHaveURL(/\/departements$/); // un seul département, à choisir d'abord
  await page.getByLabel("Chercher un département").fill("haute sav");
  await page.getByRole("checkbox", { name: /Haute-Savoie/ }).click();
  await page.getByRole("button", { name: "Valider et ouvrir la carte" }).click();
  await page.waitForURL("**/carte**");
  expect(await statut("GET", "/api/crm/leads")).toBe(200);
  expect(await statut("GET", "/api/parcelle/75101000AB0001")).toBe(403); // hors de son département
  expect(await statut("POST", "/api/departements", { deps: ["75"] })).toBe(400);
  for (const u of ["/api/export", "/api/etudes", "/api/courriers/generate", "/api/promoteurs", "/api/oauth/authorize"]) expect(await statut("POST", u), u).toBe(402);
  await page.goto("/courriers");
  await page.getByRole("link", { name: "Passer à Avancé" }).click();
  await page.getByRole("button", { name: "Passer à Avancé" }).click();
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("heading", { name: "Vous avez l'offre Avancé" })).toBeVisible();
  for (const u of ["/api/export", "/api/etudes", "/api/courriers/generate"]) expect(await statut("POST", u), u).toBe(400); // ouvert, demande vide refusée
  for (const u of ["/api/promoteurs", "/api/oauth/authorize"]) expect(await statut("POST", u), u).toBe(402);
  await page.goto("/claude");
  await page.getByRole("link", { name: "Passer à Pro" }).click();
  await page.getByRole("button", { name: "Passer à Pro" }).click();
  await expect(page.getByText("price_pro")).toBeVisible();
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("heading", { name: "Vous avez l'offre Pro" })).toBeVisible();
  await page.goto("/claude");
  const lien = new URL((await page.getByRole("link", { name: "Connecter Claude" }).getAttribute("href"))!);
  expect(lien.origin + lien.pathname).toBe("https://claude.ai/customize/connectors");
  expect(lien.searchParams.get("connectorUrl")).toMatch(/\/api\/mcp$/);
  expect(await statut("POST", "/api/promoteurs")).toBe(200);

  expect(await statut("GET", "/api/parcelle/75101000AB0001")).not.toBe(403); // toute la France
  expect(await statut("GET", "/api/faisabilite")).toBe(402);
  await page.goto("/faisabilite");
  await expect(page.getByText("Compris dans l'offre Ultime, à 799 € par mois.")).toBeVisible();

  await page.goto("/compte");
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByText(/^Pro, 299 € par mois. Essai gratuit : premier paiement le /)).toBeVisible();
  await page.getByLabel("Mot de passe actuel").fill("trois chats bleus");
  await page.getByLabel("Nouveau mot de passe").fill("quatre chiens gris");
  await page.getByRole("button", { name: "Changer le mot de passe" }).click();
  await expect(page.getByText("Mot de passe changé.")).toBeVisible();
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.waitForURL("**/login");

  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("trois chats bleus");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText("Adresse e-mail ou mot de passe incorrect.")).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill("quatre chiens gris");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("**/carte**"); // l'offre est toujours là

  await page.goto("/compte");
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  await page.getByLabel("Mot de passe, pour confirmer").fill("quatre chiens gris");
  await page.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("ont été supprimés")).toBeVisible();
});
