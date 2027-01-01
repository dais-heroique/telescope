import { z } from "zod";

/** Identifiant de l'espace commun ouvert par le code d'accès (il sert aussi d'adresse, sans en être une vraie). */
export const ACCESS_USER = "acces@vigie";
/** Nom court d'une personne, d'après son adresse. */
export const nomCourt = (e: string | null | undefined) => (e === ACCESS_USER ? "Espace commun" : e ? e.split("@")[0]! : "—");

export const PASSWORD_MIN = 10;
const COMMON = ["motdepasse", "password", "azertyuiop", "qwertyuiop", "1234567890", "0123456789", "0000000000", "1111111111", "azerty1234", "azerty123456", "123456789a", "immobilier"];

/** Message d'erreur en clair, ou `null` si le mot de passe convient. La longueur protège mieux que les caractères imposés. */
export function passwordProblem(password: string, email = ""): string | null {
  if (password.length < PASSWORD_MIN) return `Au moins ${PASSWORD_MIN} caractères.`;
  if (password.length > 200) return "200 caractères au maximum.";
  const p = password.toLowerCase();
  if (COMMON.includes(p) || new Set(p).size < 4) return "Ce mot de passe est trop facile à deviner.";
  if (email && p === email.trim().toLowerCase()) return "Le mot de passe ne peut pas être votre adresse e-mail.";
  return null;
}

export const emailSchema = z.string().trim().toLowerCase().max(200).pipe(z.email("Adresse e-mail invalide."));

/** Page où revenir après connexion : uniquement une adresse interne au site. */
export function safeNext(next: string | null | undefined, fallback = "/carte"): string {
  if (!next || !next.startsWith("/")) return fallback;
  try {
    const u = new URL(next, "https://conforva.invalid");
    const interne = u.pathname + u.search + u.hash;
    // « /.//ailleurs.fr » devient « //ailleurs.fr » une fois simplifié : le navigateur y verrait un autre site
    return u.origin === "https://conforva.invalid" && !/^\/[/\\]/.test(interne) ? interne : fallback;
  } catch {
    return fallback;
  }
}
