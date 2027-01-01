"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { passwordProblem, PASSWORD_MIN, safeNext } from "@/lib/auth/rules";
import { AuthCard, Field, FormError, send, useSubmit } from "./ui";

const withNext = (path: string, next: string | null) => (next ? `${path}?next=${encodeURIComponent(next)}` : path);

export function LoginForm({ next, notice }: { next: string | null; notice?: string }) {
  const [mode, setMode] = useState<"compte" | "code">("compte");
  const [v, setV] = useState({ email: "", password: "", code: "" });
  const { busy, submit, setErr, error } = useSubmit();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value });

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const r = await submit("/api/auth/login", mode === "code" ? { code: v.code } : { email: v.email, password: v.password });
    if (r.ok) window.location.href = safeNext(next);
    else setV({ ...v, password: "", code: "" });
  }

  return (
    <AuthCard
      title="Se connecter"
      footer={
        <>
          <p>Pas encore de compte ? <Link href={withNext("/inscription", next)}>Créer un compte</Link></p>
          <p>
            <button type="button" className="underline underline-offset-4 hover:text-foreground" onClick={() => { setErr(null); setMode(mode === "code" ? "compte" : "code"); }}>
              {mode === "code" ? "Se connecter avec une adresse e-mail" : "J'ai un code d'accès"}
            </button>
          </p>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {notice && <p role="status" className="rounded-md border bg-card px-3 py-2 text-sm">{notice}</p>}
        {mode === "code" ? (
          <Field key="code" label="Code d'accès" name="code" type="password" inputMode="numeric" autoComplete="off" autoFocus required value={v.code} onChange={set("code")} />
        ) : (
          <>
            <Field label="Adresse e-mail" name="email" type="email" autoComplete="email" autoFocus required value={v.email} onChange={set("email")} />
            <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" required value={v.password} onChange={set("password")} />
            <p className="text-sm"><Link href="/mot-de-passe-oublie" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">Mot de passe oublié ?</Link></p>
          </>
        )}
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Connexion…" : "Se connecter"}</Button>
      </form>
    </AuthCard>
  );
}

export function RegisterForm({ next }: { next: string | null }) {
  const [v, setV] = useState({ name: "", email: "", password: "" });
  const [sent, setSent] = useState(false);
  const [local, setLocal] = useState<string | null>(null);
  const { busy, submit, error, field } = useSubmit();
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => { setLocal(null); setV({ ...v, [k]: e.target.value }); };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const problem = passwordProblem(v.password, v.email);
    if (problem) return setLocal(problem);
    const r = await submit("/api/auth/register", { ...v, name: v.name || undefined });
    if (!r.ok) return;
    if (r.checkEmail) setSent(true);
    else window.location.href = safeNext(next);
  }

  if (sent)
    return (
      <AuthCard title="Vérifiez votre boîte mail" intro={<>Un e-mail a été envoyé à <strong className="text-foreground">{v.email}</strong>. Cliquez sur le lien pour activer votre compte. Pensez à vérifier vos courriers indésirables.</>}>
        <Button asChild variant="outline"><Link href={withNext("/login", next)}>Aller à la connexion</Link></Button>
      </AuthCard>
    );
  return (
    <AuthCard title="Créer un compte" footer={<p>Déjà inscrit ? <Link href={withNext("/login", next)}>Se connecter</Link></p>}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label="Nom (facultatif)" name="name" autoComplete="name" maxLength={80} value={v.name} onChange={set("name")} />
        <Field label="Adresse e-mail" name="email" type="email" autoComplete="email" required value={v.email} onChange={set("email")} error={field("email")} />
        <Field label="Mot de passe" name="password" type="password" autoComplete="new-password" required value={v.password} onChange={set("password")} hint={`${PASSWORD_MIN} caractères au minimum. Vous pouvez utiliser une phrase courte.`} error={local ?? field("password")} />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Création…" : "Créer mon compte"}</Button>
        <p className="text-xs text-muted-foreground">Votre adresse sert uniquement à gérer votre compte. <Link href="/confidentialite" className="underline underline-offset-4">Confidentialité</Link></p>
      </form>
    </AuthCard>
  );
}

export function ForgotForm({ available }: { available: boolean }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, submit, error } = useSubmit();
  const back = <p><Link href="/login">Retour à la connexion</Link></p>;
  if (!available) return <AuthCard title="Mot de passe oublié" intro="La réinitialisation par e-mail n'est pas encore disponible." footer={back}>{null}</AuthCard>;
  if (sent) return <AuthCard title="Vérifiez votre boîte mail" intro={<>Si un compte existe avec <strong className="text-foreground">{email}</strong>, vous allez recevoir un lien pour choisir un nouveau mot de passe. Il est valable 1 heure.</>} footer={back}>{null}</AuthCard>;
  return (
    <AuthCard title="Mot de passe oublié" intro="Indiquez votre adresse : nous vous envoyons un lien pour en choisir un nouveau." footer={back}>
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); if ((await submit("/api/auth/forgot", { email })).ok) setSent(true); }}>
        <Field label="Adresse e-mail" name="email" type="email" autoComplete="email" autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Envoi…" : "Recevoir le lien"}</Button>
      </form>
    </AuthCard>
  );
}

export function ResetForm({ token }: { token: string | null }) {
  const [password, setPassword] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const { busy, submit, error, field } = useSubmit();
  const again = <p><Link href="/mot-de-passe-oublie">Demander un nouveau lien</Link></p>;
  if (!token) return <AuthCard title="Lien incomplet" intro="Ouvrez le lien complet reçu par e-mail, ou demandez-en un nouveau." footer={again}>{null}</AuthCard>;
  return (
    <AuthCard title="Nouveau mot de passe" footer={error ? again : undefined}>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const problem = passwordProblem(password);
          setLocal(problem);
          if (!problem && (await submit("/api/auth/reset", { token, password })).ok) window.location.href = "/carte";
        }}
      >
        <Field label="Nouveau mot de passe" name="password" type="password" autoComplete="new-password" autoFocus required value={password} onChange={(e) => { setLocal(null); setPassword(e.target.value); }} hint={`${PASSWORD_MIN} caractères au minimum.`} error={local ?? field("password")} />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Enregistrement…" : "Enregistrer"}</Button>
      </form>
    </AuthCard>
  );
}

export function VerifyEmail({ token }: { token: string | null }) {
  const [state, setState] = useState<"busy" | "ok" | string>(token ? "busy" : "Ouvrez le lien complet reçu par e-mail.");
  const once = useRef(false); // le lien ne sert qu'une fois
  useEffect(() => {
    if (!token || once.current) return;
    once.current = true;
    void send("/api/auth/verify", { token }).then((r) => setState(r.ok ? "ok" : (r.error ?? "")));
  }, [token]);
  if (state === "busy") return <AuthCard title="Vérification…">{null}</AuthCard>;
  if (state === "ok") return <AuthCard title="Adresse confirmée" intro="Votre compte est ouvert."><Button asChild size="lg" className="w-full"><Link href="/login">Se connecter</Link></Button></AuthCard>;
  return <AuthCard title="Lien non valable" intro={`${state} Connectez-vous avec votre mot de passe pour recevoir un nouveau lien.`}><Button asChild size="lg" className="w-full"><Link href="/login">Se connecter</Link></Button></AuthCard>;
}

export function AuthorizeForm({ params, compte, site, pro }: { params: Record<string, string | undefined>; compte: string; site: string | null; pro: boolean }) {
  const { busy, submit, error } = useSubmit();
  if (!pro)
    return (
      <AuthCard title="Claude fait partie de l'offre Pro" intro={`Le compte ${compte} n'a pas cette offre. Prenez-la, puis relancez la connexion.`}>
        <Button asChild size="lg" className="w-full"><Link href="/abonnement?offre=pro">Voir l&apos;offre Pro</Link></Button>
      </AuthCard>
    );
  if (!site) return <AuthCard title="Lien incomplet" intro="Relancez la connexion depuis Claude.">{null}</AuthCard>;
  // N'importe quel site peut demander cet accès : le nom « Claude » n'est affiché que pour les siens, et pour Claude Code, qui répond sur l'ordinateur même
  const claude = /(^|\.)claude\.(ai|com)$/.test(site) || site === "localhost" || site === "127.0.0.1";
  const qui = claude ? "Claude" : site;
  return (
    <AuthCard
      title={claude ? "Connecter Claude à Conforva" : `Donner accès à ${site} ?`}
      intro={<>{claude ? "" : "Attention, cette demande ne vient pas de Claude. Refusez si vous ne connaissez pas ce site. "}{qui} pourra consulter la carte, les fiches et les études, et lire ou compléter votre CRM. Accès donné par <strong className="text-foreground">{compte}</strong>, avec retour vers <strong className="text-foreground">{site}</strong>.</>}
      footer={<p>Vous n&apos;avez rien demandé ? <Link href="/carte">Refuser et revenir à Conforva</Link></p>}
    >
      <form className="space-y-4" onSubmit={async (e) => { e.preventDefault(); const r = await submit("/api/oauth/authorize", params); if (r.ok && r.redirectTo) window.location.href = r.redirectTo; }}>
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" disabled={busy}>{busy ? "Connexion…" : `Autoriser ${qui}`}</Button>
      </form>
    </AuthCard>
  );
}
