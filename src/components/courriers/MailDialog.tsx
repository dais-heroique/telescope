"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, Loader2 } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Fenetre } from "@/components/ui/fenetre";
import { appel, envoi, telecharger } from "@/lib/client";
import { useAction } from "@/lib/hooks";

export type MailScope = { idus: string[] } | { search: Record<string, unknown> };
interface Preview { selected: number; letters: number; excludedOpposition: number; duplicates: number; manque: string[]; sample: { destinataire: string; adresse: string; subject: string; body: string } | null }
interface Template { id: string; name: string; subject: string | null; body: string }
const s = (n: number) => (n > 1 ? "s" : "");

/** Génération de courriers (PDF, publipostage CSV) pour une parcelle ou pour la sélection de la carte. */
export function MailDialog({ scope, onClose }: { scope: MailScope; onClose: () => void }) {
  const tpls = useQuery({ queryKey: ["letter-templates"], queryFn: () => appel<{ templates: Template[] }>("/api/courriers/templates").then((r) => r.templates) });
  const [choisi, setChoisi] = useState("");
  const tpl = choisi || tpls.data?.[0]?.id || "";
  const demande = (format: string, signal?: AbortSignal) => ({ ...envoi("POST", { templateId: tpl, format, ...scope }), signal });
  const apercu = useQuery({ queryKey: ["mail-apercu", tpl, scope], enabled: !!tpl, retry: false, gcTime: 0, queryFn: ({ signal }) => appel<Preview>("/api/courriers/generate", demande("preview", signal)) });
  const { enCours, lancer } = useAction();
  const p = apercu.data;
  const err = (tpls.error ?? apercu.error) as Error | null;
  const pret = !enCours && !!p?.letters && !p.manque.length;

  return (
    <Fenetre titre="Courriers aux propriétaires" onClose={onClose}>
      <p className="mb-3 text-xs text-muted-foreground">Une seule lettre par propriétaire, et aucune aux adresses de votre liste d&apos;opposition. Pour un particulier, la lettre est adressée « Au propriétaire », à l&apos;adresse du bien.</p>
      <label className="text-xs">Modèle
        <select className="mt-1 h-9 w-full rounded-md border bg-card px-2 text-sm" value={tpl} onChange={(e) => setChoisi(e.target.value)}>{tpls.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </label>
      <p className="mt-1 text-xs"><Link href="/courriers" className="underline">Modifier les modèles, l&apos;agence et la signature</Link></p>
      {apercu.isFetching && <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Recherche des destinataires…</p>}
      {p && (
        <div className="mt-3 space-y-2 text-sm">
          <p><strong>{p.letters}</strong> lettre{s(p.letters)} pour {p.selected} bien{s(p.selected)}{p.duplicates ? `, ${p.duplicates} doublon${s(p.duplicates)} écarté${s(p.duplicates)}` : ""}{p.excludedOpposition ? `, ${p.excludedOpposition} en opposition` : ""}</p>
          {p.manque.length > 0 && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-xs">Il manque {p.manque.join(", ")} : la lettre partirait avec des trous. <Link href="/courriers" className="font-medium underline">Remplir maintenant</Link></p>}
          {p.sample && (
            <div className="rounded-lg border bg-card p-3 text-xs">
              <p className="font-semibold">{p.sample.destinataire}</p><p className="text-muted-foreground">{p.sample.adresse}</p>
              {p.sample.subject && <p className="mt-2 font-medium">Objet : {p.sample.subject}</p>}
              <p className="mt-2 whitespace-pre-line">{p.sample.body.slice(0, 700)}{p.sample.body.length > 700 ? "…" : ""}</p>
            </div>
          )}
        </div>
      )}
      {err && <p role="alert" className="mt-2 text-sm text-destructive">{err.message}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Fermer</Button>
        <Button variant="outline" disabled={!pret} onClick={() => lancer("csv", () => telecharger("/api/courriers/generate", "publipostage.csv", demande("csv")))}>{enCours === "csv" ? <Loader2 className="animate-spin" /> : <FileSpreadsheet />} Publipostage CSV</Button>
        <Button disabled={!pret} onClick={() => lancer("pdf", () => telecharger("/api/courriers/generate", "courriers.pdf", demande("pdf")))}>{enCours === "pdf" ? <Loader2 className="animate-spin" /> : <FileDown />} PDF</Button>
      </div>
    </Fenetre>
  );
}
