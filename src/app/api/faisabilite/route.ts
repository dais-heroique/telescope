import { after } from "next/server";
import { z } from "zod";
import { FAISABILITES_ESSAI, FAISABILITES_PAR_MOIS } from "@/config/offres";
import { IDU_RE } from "@/lib/data/parsers";
import { MAX_PARCELLES, PROGRAMMES, type Programme } from "@/lib/faisabilite/types";
import { route } from "@/lib/server/api";
import { fail, tooMany } from "@/lib/server/auth-route";
import { iaPrete, lister, maximum, ouvrir, realiser, utilisees } from "@/lib/server/faisabilite";
import { allow } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
/** L'étude se prépare après la réponse, dans la même exécution : elle prend une à quatre minutes. */
export const maxDuration = 300;

export const GET = route({ plan: "ultime" }, async ({ user }) => ({ etudes: await lister(user.id), utilisees: await utilisees(user.id), max: await maximum(user.id), prete: iaPrete() }));

const body = z.object({
  idus: z.array(z.string().regex(IDU_RE)).min(1).max(MAX_PARCELLES),
  programme: z.enum(Object.keys(PROGRAMMES) as [Programme, ...Programme[]]),
  souhaits: z.string().trim().max(800).default(""),
  demolir: z.boolean().default(true),
  /** Règlement ajouté par la personne : texte du PDF, page par page, extrait par son navigateur. */
  reglement: z.object({ nom: z.string().max(200), pages: z.array(z.string().max(40_000)).min(1).max(1500) }).optional(),
});

export const POST = route({ plan: "ultime", body }, async ({ user, body }) => {
  if (!iaPrete()) return fail(503, "Les études de faisabilité ouvrent bientôt.");
  if (!(await allow("faisabilite", user.id, 12, 3600))) return tooMany();
  const max = await maximum(user.id);
  const id = await ouvrir(user.id, body, max);
  if (!id) return fail(429, max === FAISABILITES_ESSAI ? `L'essai gratuit comprend ${max} études, et elles sont utilisées. Vous en aurez ${FAISABILITES_PAR_MOIS} par mois dès le premier paiement.` : `Les ${FAISABILITES_PAR_MOIS} études de ce mois sont utilisées. Le compteur repart à zéro le 1er du mois.`);
  after(() => realiser(id, body));
  return { id };
});
