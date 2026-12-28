"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const EXEMPLES = [
  "Trouve-moi à Annecy les immeubles entiers détenus par une société, avec un DPE F ou G, et classe-les.",
  "Fais-moi l'étude de marché de Thonon-les-Bains.",
  "Ajoute la parcelle 74010000BY0129 à mon CRM, avec une relance le 15 du mois prochain.",
];

/** Lien officiel de Claude : ouvre l'ajout du connecteur avec le nom et l'adresse déjà remplis. */
export const lienClaude = (url: string) => `https://claude.ai/customize/connectors?${new URLSearchParams({ modal: "add-custom-connector", connectorName: "Conforva", connectorUrl: url })}`;

export function ClaudeConnect({ url }: { url: string }) {
  const [copie, setCopie] = useState(false);
  return (
    <main className="mx-auto max-w-2xl px-5 py-6">
      <Link href="/carte" className="text-sm text-muted-foreground hover:underline">← Carte</Link>
      <h1 className="titre mt-2 text-4xl font-bold">Connecter Claude</h1>
      <p className="mt-3 max-w-[60ch] leading-relaxed text-muted-foreground">Une fois connecté, Claude peut chercher des biens, consulter les fiches et mettre à jour votre CRM à votre demande.</p>
      <Button asChild size="lg" className="mt-6"><a href={lienClaude(url)} target="_blank" rel="noopener">Connecter Claude</a></Button>
      <p className="mt-3 max-w-[60ch] text-sm text-muted-foreground">La page de Claude s&apos;ouvre avec les champs déjà remplis. Connectez-vous à votre compte Claude, cliquez sur « Ajouter », puis sur « Autoriser Claude ».</p>

      <h2 className="mt-10 font-semibold">Exemples de demandes</h2>
      <ul className="mt-3 divide-y border-y">
        {EXEMPLES.map((e) => <li key={e} className="py-3 leading-relaxed">{e}</li>)}
      </ul>

      <details className="mt-8 text-sm">
        <summary className="cursor-pointer font-medium">La page de Claude ne s&apos;est pas remplie ?</summary>
        <p className="mb-2 mt-2 text-muted-foreground">Dans Claude, ouvrez Personnaliser, Connecteurs, puis ajoutez un connecteur personnalisé nommé « Conforva » avec cette adresse :</p>
        <div className="flex gap-2">
          <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Adresse du connecteur" className="h-9 min-w-0 flex-1 rounded-md border bg-card px-3 font-mono text-sm" data-testid="mcp-url" />
          <Button variant="outline" onClick={() => void navigator.clipboard.writeText(url).then(() => setCopie(true), () => undefined)}>{copie ? "Copié" : "Copier"}</Button>
        </div>
      </details>
      <p className="mt-6 max-w-[60ch] text-sm text-muted-foreground">Ce que Claude lit dans Conforva passe par votre compte Claude, chez Anthropic. Vous pouvez retirer l&apos;accès à tout moment, dans Claude ou depuis <Link href="/compte" className="underline underline-offset-4">votre compte</Link>.</p>
    </main>
  );
}
