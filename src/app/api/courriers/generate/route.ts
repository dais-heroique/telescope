import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/server/api";
import { newId } from "@/lib/server/crm";
import { IDU_RE } from "@/lib/data/parsers";
import { appQueryOne, query, runAll } from "@/lib/server/db";
import { buildLetters, getSettings, type ParcelOwnerRow } from "@/lib/server/letters";
import { renderLettersPdf } from "@/lib/server/letters-pdf";
import { searchParcels, searchSchema } from "@/lib/server/search";
import { enLots, withData } from "@/lib/server/shards";

export const runtime = "nodejs";
export const maxDuration = 60;

const body = z.object({
  templateId: z.string().max(40),
  idus: z.array(z.string().regex(IDU_RE)).max(500).optional(),
  search: searchSchema.omit({ limit: true, offset: true }).optional(),
  format: z.enum(["pdf", "csv", "preview"]),
});

const COLS = "f.idu, f.adresse, f.insee, f.section, f.numero, f.contenance, f.lon, f.lat, f.is_pm, f.pm_siren, f.pm_denomination, f.pm_groupe";
const csvCell = (v: string) => (/[;"\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"` : v);

/** Génère les courriers (un par propriétaire, dédoublonnés, liste d'opposition respectée) : PDF, CSV de publipostage ou simple aperçu. */
export const POST = route({ plan: "avance", body }, async ({ user, body }) => {
  const tpl = await appQueryOne<{ id: string; subject: string | null; body: string }>("select id, subject, body from templates where id = ? and owner = ?", [body.templateId, user.id]);
  if (!tpl) return NextResponse.json({ error: "Ce modèle n'existe plus." }, { status: 404 });

  let rows: ParcelOwnerRow[];
  if (body.idus?.length) {
    rows = [];
    for (const idus of await enLots([...new Set(body.idus)])) rows.push(...(await withData({ idus }, () => query<ParcelOwnerRow>(`select ${COLS} from parcelles f where f.idu in (${idus.map(() => "?").join(",")})`, idus))));
  } else if (body.search) {
    const res = await searchParcels<ParcelOwnerRow>({ ...body.search, limit: 500, offset: 0 }, { columns: COLS, rawLimit: 500 });
    if (res.tooWide) return NextResponse.json({ error: "Zone trop large : rapprochez-vous ou dessinez une zone plus petite." }, { status: 400 });
    rows = res.rows;
  } else return NextResponse.json({ error: "Aucun bien sélectionné." }, { status: 400 });
  if (!rows.length) return NextResponse.json({ error: "Aucun bien dans la sélection." }, { status: 400 });

  const settings = await getSettings(user.id);
  const { letters, excludedOpposition, duplicates, manque } = await buildLetters(user.id, rows, tpl, settings);
  if (body.format === "preview") {
    return { selected: rows.length, letters: letters.length, excludedOpposition, duplicates, manque, sample: letters[0] ? { destinataire: letters[0].recipient.destinataire, adresse: letters[0].recipient.ligneAdresse, subject: letters[0].subject, body: letters[0].body } : null };
  }
  if (!letters.length) return NextResponse.json({ error: "Tous les destinataires sont exclus : déjà servis ou dans votre liste d'opposition." }, { status: 400 });
  if (manque.length) return NextResponse.json({ error: `À remplir d'abord dans Courriers : ${manque.join(", ")}.` }, { status: 400 });

  // L'historique n'est écrit qu'une fois le fichier prêt
  const batch = newId();
  const noter = () =>
    runAll(letters.map((l) => ({ sql: "insert into mailings (id, owner, batch_id, idu, template_id, recipient, address, kind, created_by) values (?,?,?,?,?,?,?,?,?)", args: [newId(), user.id, batch, l.recipient.idu, tpl.id, l.recipient.destinataire, l.recipient.ligneAdresse, body.format, user.email] })));
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = { "X-Letters": String(letters.length), "X-Excluded": String(excludedOpposition), "X-Duplicates": String(duplicates) };
  if (body.format === "pdf") {
    const pdf = await renderLettersPdf(letters.map((l) => ({ recipient: l.recipient, subject: l.subject, body: l.body, date: l.vars.date })), settings);
    await noter();
    return new Response(new Uint8Array(pdf), { headers: { ...headers, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="courriers-${stamp}.pdf"` } });
  }
  const head = ["destinataire", "adresse_destinataire", "societe", "adresse_bien", "reference_cadastrale", "commune", "surface_m2", "objet", "texte"];
  const lines = [head.join(";"), ...letters.map((l) => [l.recipient.destinataire, l.recipient.ligneAdresse, l.recipient.societe, l.recipient.adresseBien, l.recipient.reference, l.recipient.commune, l.recipient.surface, l.subject, l.body.replace(/\n/g, " ")].map(csvCell).join(";"))];
  await noter();
  return new Response("﻿" + lines.join("\r\n"), { headers: { ...headers, "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="publipostage-${stamp}.csv"` } });
});
