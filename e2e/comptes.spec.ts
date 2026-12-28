import { expect, test } from "@playwright/test";

// Serveur lancé avec AUTH_SECRET et sans BREVO_API_KEY (compte ouvert sans confirmation par e-mail)
test("accueil → inscription → mot de passe → déconnexion → suppression du compte", async ({ page }) => {
  const email = process.env.E2E_EMAIL ?? `essai-${Date.now()}@exemple.fr`;
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("avant l'annonce");
  await page.getByText("Terrains sans bâtiment").click();
  await expect(page.getByText("59 parcelles sur 485")).toBeVisible();
  await page.getByRole("link", { name: "Créer un compte" }).first().click();

  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill("court");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByText("Au moins 10 caractères.")).toBeVisible();
  await page.getByLabel("Mot de passe", { exact: true }).fill("trois chats bleus");
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await page.waitForURL("**/carte**");

  await page.goto("/compte");
  await expect(page.getByText(email)).toBeVisible();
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
  await page.waitForURL("**/carte**");

  await page.goto("/compte");
  await page.getByRole("button", { name: "Supprimer mon compte" }).click();
  await page.getByLabel("Mot de passe, pour confirmer").fill("quatre chiens gris");
  await page.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("ont été supprimés")).toBeVisible();
});
