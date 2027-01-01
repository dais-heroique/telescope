/** Appels au serveur depuis les écrans : une erreur devient toujours une phrase lisible. */
async function reponse(url: string, init?: RequestInit): Promise<Response> {
  const r = await fetch(url, init).catch((e: unknown) => {
    if (init?.signal?.aborted) throw e;
    throw new Error("Connexion impossible. Vérifiez votre réseau, puis réessayez.");
  });
  if (r.ok) return r;
  const { error } = (await r.json().catch(() => ({}))) as { error?: unknown };
  throw new Error(typeof error === "string" ? error : "Le service ne répond pas. Réessayez dans un instant.");
}

export const envoi = (method: string, corps?: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: corps === undefined ? undefined : JSON.stringify(corps) });

export const appel = async <T,>(url: string, init?: RequestInit): Promise<T> => (await reponse(url, init)).json() as Promise<T>;

/** Demande un fichier au serveur et l'enregistre sur l'ordinateur. */
export async function telecharger(url: string, nom: string, init?: RequestInit): Promise<void> {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await (await reponse(url, init)).blob());
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000); // le navigateur lit l'adresse après le clic
}
