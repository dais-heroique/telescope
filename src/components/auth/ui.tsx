"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { Logo } from "@/components/logo";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AuthCard({ title, intro, children, footer }: { title: string; intro?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-5 py-10">
      <Link href="/" aria-label="Accueil Conforva" className="mb-8 self-start"><Logo /></Link>
      <h1 className="titre text-3xl font-bold">{title}</h1>
      {intro && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{intro}</p>}
      <div className="mt-6">{children}</div>
      {footer && <div className="mt-6 space-y-2 border-t pt-4 text-sm text-muted-foreground [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4">{footer}</div>}
    </main>
  );
}

export function Field({ label, hint, error, type = "text", ...props }: { label: string; hint?: string; error?: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const secret = type === "password";
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input id={id} type={secret && shown ? "text" : type} aria-invalid={Boolean(error)} aria-describedby={error || hint ? `${id}-d` : undefined} className={`h-10 text-base sm:text-sm ${secret ? "pr-10" : ""} ${error ? "border-destructive" : ""}`} {...props} />
        {secret && (
          <button type="button" onClick={() => setShown(!shown)} aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"} className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
      {(error || hint) && <p id={`${id}-d`} className={`text-xs ${error ? "text-destructive" : "text-muted-foreground"}`}>{error ?? hint}</p>}
    </div>
  );
}

export const FormError = ({ children }: { children: React.ReactNode }) => (children ? <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{children}</p> : null);

export interface Reply { ok: boolean; status: number; error?: string; field?: string; checkEmail?: boolean; redirectTo?: string }

export async function send(url: string, body?: unknown, method = "POST"): Promise<Reply> {
  try {
    const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as Partial<Reply>;
    return { ...j, ok: r.ok, status: r.status, error: r.ok ? undefined : (j.error ?? "Une erreur est survenue. Réessayez.") };
  } catch {
    return { ok: false, status: 0, error: "Connexion impossible. Vérifiez votre accès à Internet." };
  }
}

/** Envoi d'un formulaire : état occupé et dernière erreur. */
export function useSubmit() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Reply | null>(null);
  async function submit(url: string, body?: unknown, method?: string) {
    setBusy(true);
    setErr(null);
    const r = await send(url, body, method);
    if (!r.ok) setErr(r);
    setBusy(false);
    return r;
  }
  return { busy, submit, setErr, field: (f: string) => (err?.field === f ? err.error : null), error: err && !err.field ? err.error : null };
}
