import Link from "next/link";
import { titre } from "@/app/fonts";
import { Logo } from "@/components/logo";
import { EDITEUR } from "@/config/site";

export function PiedDePage() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 py-6 text-sm text-muted-foreground">
        <p>Données publiques françaises, Licence Ouverte 2.0.</p>
        <nav className="flex flex-wrap gap-x-5 gap-y-1" aria-label="Informations légales">
          {EDITEUR.email && <a href={`mailto:${EDITEUR.email}`} className="hover:text-foreground hover:underline">{EDITEUR.email}</a>}
          <Link href="/confidentialite" className="hover:text-foreground hover:underline">Confidentialité</Link>
          <Link href="/mentions-legales" className="hover:text-foreground hover:underline">Mentions légales</Link>
        </nav>
      </div>
    </footer>
  );
}

/** Page de texte (confidentialité, mentions légales). */
export function PageTexte({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={`${titre.variable} flex min-h-dvh flex-col`}>
      <header className="mx-auto w-full max-w-3xl px-5 py-4"><Link href="/" aria-label="Accueil Conforva"><Logo /></Link></header>
      <main className="mx-auto w-full max-w-3xl flex-1 px-5 pb-16 pt-6 [&_a]:underline [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_li]:mb-1.5 [&_p]:mb-3 [&_p]:leading-relaxed [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="titre mb-6 text-4xl font-bold">{title}</h1>
        {children}
      </main>
      <PiedDePage />
    </div>
  );
}
