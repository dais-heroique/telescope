import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import type { Plan } from "@/config/offres";
import { ACCESS_USER } from "@/lib/auth/rules";
import { planDe } from "./abonnement";
import { sessionAccount } from "./accounts";
import { departementsDe } from "./zones";

/**
 * Deux façons d'entrer :
 *  - un compte (adresse e-mail + mot de passe) : espace personnel, données séparées ;
 *  - le code d'accès (variable ACCESS_CODE, jamais écrite dans le dépôt) : espace commun ACCESS_USER.
 * La session est un cookie signé (JWT, 60 jours). Elle porte une version : changer le mot de passe, ou le code d'accès, l'annule partout.
 */
export const SESSION_COOKIE = "conforva_session";
export { ACCESS_USER };
const SESSION_DAYS = 60;

const secretKey = () => {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) return null;
  return new TextEncoder().encode(s);
};

/** Authentification désactivée uniquement en développement local si AUTH_SECRET est absent. */
export const authDisabled = () => !secretKey() && process.env.NODE_ENV !== "production";

export interface User {
  /** Propriétaire des données : identifiant du compte, ou ACCESS_USER pour l'espace du code d'accès. */
  id: string;
  email: string;
  name: string | null;
  isAdmin: boolean;
  /** Offre en cours ; `null` tant qu'aucun abonnement n'est actif. */
  plan: Plan | null;
  /** Départements ouverts : `null` pour toute la France, liste vide tant que rien n'est choisi. */
  deps: string[] | null;
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Comparaison à temps constant du code saisi avec le code d'accès. */
export function accessCodeOk(code: string): boolean {
  const expected = (process.env.ACCESS_CODE ?? "").trim();
  if (!expected) return false; // sans ACCESS_CODE configuré, personne ne peut se connecter
  return timingSafeEqual(digest(code), digest(expected));
}

/** Version des sessions ouvertes avec le code d'accès : une empreinte du code, qui ne permet pas de le retrouver. `null` si aucun code n'est réglé. */
export function accessVersion(): string | null {
  const code = (process.env.ACCESS_CODE ?? "").trim();
  const key = secretKey();
  return code && key ? createHmac("sha256", key).update(`code:${code}`).digest("base64url").slice(0, 16) : null;
}

export type Version = number | string;

export async function signSession(sub: string, version?: Version): Promise<string> {
  const key = secretKey();
  if (!key) throw new Error("AUTH_SECRET manquant");
  return new SignJWT(version ? { sv: version } : {}).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuedAt().setExpirationTime(`${SESSION_DAYS}d`).sign(key);
}

/** Jeton (session du site ou connecteur Claude) → utilisateur, si le compte existe toujours et que la session n'a pas été annulée. */
export async function resolveUser(sub: unknown, version: unknown): Promise<User | null> {
  if (typeof sub !== "string") return null;
  if (sub === ACCESS_USER) return version !== accessVersion() || version === null ? null : { id: ACCESS_USER, email: ACCESS_USER, name: "Accès Conforva", isAdmin: true, plan: "ultime", deps: null };
  const a = await sessionAccount(sub, version);
  if (!a || a.session_version !== version) return null;
  const plan = await planDe(a.id);
  return { id: a.id, email: a.email, name: a.name, isAdmin: false, plan, deps: await departementsDe(a.id, plan) };
}

/** Jeton signé à usage précis (« purpose ») : connecteur Claude (client, code d'autorisation, accès, renouvellement). */
export async function signJwt(purpose: string, claims: Record<string, unknown>, ttl: string): Promise<string> {
  const key = secretKey();
  if (!key) throw new Error("AUTH_SECRET manquant");
  return new SignJWT({ ...claims, purpose }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime(ttl).sign(key);
}

export async function verifyJwt(token: string, purpose: string): Promise<JWTPayload | null> {
  const key = secretKey();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return payload.purpose === purpose ? payload : null;
  } catch {
    return null;
  }
}

export const cookieOptions = () => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge: SESSION_DAYS * 86400 });

/** Utilisateur courant, ou `null`. */
export async function getUser(): Promise<User | null> {
  if (authDisabled()) return { id: "dev@local", email: "dev@local", name: "Développeur", isAdmin: true, plan: "ultime", deps: null };
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const key = secretKey();
  if (!token || !key) return null;
  const payload = await jwtVerify(token, key, { algorithms: ["HS256"] }).then((r) => r.payload, () => null);
  if (!payload || payload.purpose) return null; // les jetons du connecteur Claude ne sont pas des sessions du site
  return resolveUser(payload.sub, payload.sv);
}

/** Ouvre une session sur la réponse. */
export async function openSession(res: NextResponse, sub: string, version: Version): Promise<NextResponse> {
  res.cookies.set(SESSION_COOKIE, await signSession(sub, version), cookieOptions());
  return res;
}
