"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { passwordProblem, PASSWORD_MIN } from "@/lib/auth/rules";
import { Field, FormError, send, useSubmit } from "./ui";

const Bloc = ({ title, intro, children }: { title: string; intro?: string; children: React.ReactNode }) => (
  <section className="border-t py-6">
    <h2 className="font-semibold">{title}</h2>
    {intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}
    <div className="mt-4 max-w-sm space-y-4">{children}</div>
  </section>
);
const Fait = ({ children }: { children: React.ReactNode }) => (children ? <p role="status" className="text-sm text-muted-foreground">{children}</p> : null);

async function logout() {
  await send("/api/auth/logout");
  window.location.href = "/login";
}

export function Compte({ email, name, partage }: { email: string; name: string | null; partage: boolean }) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-6">
      <Link href="/carte" className="text-sm text-muted-foreground hover:underline">← Carte</Link>
      <h1 className="titre mb-1 mt-2 text-3xl font-bold">Mon compte</h1>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{partage ? "Connecté avec le code d'accès" : email}</p>
        <Button variant="outline" size="sm" onClick={logout}>Se déconnecter</Button>
      </div>
      {partage ? (
        <Bloc title="Vous utilisez l'espace commun" intro="Le CRM et les courriers y sont partagés avec toutes les personnes qui ont le code. Créez un compte pour avoir votre propre espace, vide au départ.">
          <Button asChild><Link href="/inscription">Créer un compte</Link></Button>
        </Bloc>
      ) : (
        <>
          <Nom name={name} />
          <MotDePasse />
          <Appareils />
          <Suppression />
        </>
      )}
    </main>
  );
}

function Nom({ name }: { name: string | null }) {
  const [v, setV] = useState(name ?? "");
  const [done, setDone] = useState(false);
  const { busy, submit, error } = useSubmit();
  return (
    <Bloc title="Nom">
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); setDone((await submit("/api/auth/account", { name: v }, "PATCH")).ok); }}>
        <Field label="Nom affiché" name="name" autoComplete="name" maxLength={80} value={v} onChange={(e) => { setDone(false); setV(e.target.value); }} />
        <FormError>{error}</FormError>
        <Button type="submit" variant="outline" disabled={busy}>Enregistrer le nom</Button>
        <Fait>{done && "Nom enregistré."}</Fait>
      </form>
    </Bloc>
  );
}

function MotDePasse() {
  const [v, setV] = useState({ current: "", password: "" });
  const [done, setDone] = useState(false);
  const [local, setLocal] = useState<string | null>(null);
  const { busy, submit, error, field } = useSubmit();
  return (
    <Bloc title="Mot de passe" intro="Le changer déconnecte vos autres appareils.">
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setDone(false);
          const problem = passwordProblem(v.password);
          setLocal(problem);
          if (problem || !(await submit("/api/auth/password", v)).ok) return;
          setV({ current: "", password: "" });
          setDone(true);
        }}
      >
        <Field label="Mot de passe actuel" name="current" type="password" autoComplete="current-password" required value={v.current} onChange={(e) => setV({ ...v, current: e.target.value })} error={field("current")} />
        <Field label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" required value={v.password} onChange={(e) => { setLocal(null); setV({ ...v, password: e.target.value }); }} hint={`${PASSWORD_MIN} caractères au minimum.`} error={local ?? field("password")} />
        <FormError>{error}</FormError>
        <Button type="submit" variant="outline" disabled={busy}>Changer le mot de passe</Button>
        <Fait>{done && "Mot de passe changé."}</Fait>
      </form>
    </Bloc>
  );
}

function Appareils() {
  const [done, setDone] = useState(false);
  const { busy, submit, error } = useSubmit();
  return (
    <Bloc title="Autres appareils" intro="Ferme votre session partout ailleurs, et retire l'accès donné à Claude.">
      <Button variant="outline" disabled={busy} onClick={async () => setDone((await submit("/api/auth/logout-all")).ok)}>Déconnecter les autres appareils</Button>
      <FormError>{error}</FormError>
      <Fait>{done && "Les autres appareils sont déconnectés."}</Fait>
    </Bloc>
  );
}

function Suppression() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const { busy, submit, error } = useSubmit();
  return (
    <Bloc title="Supprimer le compte" intro="Votre compte, votre CRM et vos courriers sont effacés définitivement.">
      {!open ? (
        <Button variant="outline" onClick={() => setOpen(true)}>Supprimer mon compte</Button>
      ) : (
        <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if ((await submit("/api/auth/account", { password }, "DELETE")).ok) window.location.href = "/login?supprime=1"; }}>
          <Field label="Mot de passe, pour confirmer" name="password" type="password" autoComplete="current-password" autoFocus required value={password} onChange={(e) => setPassword(e.target.value)} />
          <FormError>{error}</FormError>
          <div className="flex gap-2">
            <Button type="submit" variant="destructive" disabled={busy}>Supprimer définitivement</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Annuler</Button>
          </div>
        </form>
      )}
    </Bloc>
  );
}
