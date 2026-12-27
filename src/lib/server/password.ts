import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 2 ** 15, r = 8, p = 1, LEN = 32;

const derive = (password: string, salt: Buffer, n: number, rr: number, pp: number) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password.normalize("NFKC"), salt, LEN, { N: n, r: rr, p: pp, maxmem: 256 * n * rr }, (e, k) => (e ? reject(e) : resolve(k))));

/** Empreinte scrypt salée : « scrypt$N$r$p$sel$clé ». Le mot de passe n'est jamais conservé. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return ["scrypt", N, r, p, salt.toString("base64url"), (await derive(password, salt, N, r, p)).toString("base64url")].join("$");
}

// Empreinte factice : une adresse inconnue prend le même temps de réponse qu'un mauvais mot de passe
let decoy: Promise<string> | null = null;

export async function checkPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [algo, n, rr, pp, salt, key] = (stored ?? (await (decoy ??= hashPassword("compte inexistant")))).split("$");
  if (algo !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "base64url");
  const got = await derive(password, Buffer.from(salt, "base64url"), Number(n), Number(rr), Number(pp));
  return want.length === got.length && timingSafeEqual(want, got) && Boolean(stored);
}
