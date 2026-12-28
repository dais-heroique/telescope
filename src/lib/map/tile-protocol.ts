import type { AddProtocolAction } from "maplibre-gl";

/**
 * Protocole `conforva://` : tuiles compressées (gzip) décompressées dans le navigateur. L'hébergeur ne compresse pas ce type de fichier et
 * Next.js retire l'en-tête Content-Encoding ; sans cela chaque tuile pèserait 2 à 3 fois plus lourd.
 */
export const TILE_SCHEME = "conforva";

export const loadTile: AddProtocolAction = async (params, abort) => {
  const url = `${window.location.origin}/${params.url.slice(TILE_SCHEME.length + 3)}`;
  let r = await fetch(url, { signal: abort.signal });
  if (r.status === 503) {
    // données en cours de chargement côté serveur : un second essai suffit presque toujours
    await new Promise((ok) => setTimeout(ok, 1500));
    r = await fetch(url, { signal: abort.signal });
  }
  if (r.status === 204) return { data: new ArrayBuffer(0) };
  if (!r.ok || !r.body) throw new Error(`tuile indisponible (${r.status})`);
  const data = r.headers.get("content-type") === "application/gzip" ? await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : await r.arrayBuffer();
  return { data };
};
