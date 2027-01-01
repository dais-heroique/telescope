"use client";

import Link from "next/link";
import { useTheme } from "next-themes";
import { BarChart3, Command, DraftingCompass, PanelLeft, KanbanSquare, Mail, Moon, Sparkles, Sun, UserRound } from "lucide-react";
import { Logo, LogoMark } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { MODULE_LIST } from "@/config/modules";
import { useUi } from "@/lib/store";

/** Choix du métier : dans la barre du haut, ou dans le panneau sur un téléphone. */
export function Modules({ className = "" }: { className?: string }) {
  const { module, setModule } = useUi();
  return (
    <nav className={`flex items-center gap-1 ${className}`} aria-label="Modules métiers">
      {MODULE_LIST.map((m) => (
        <button
          key={m.id}
          onClick={() => setModule(m.id)}
          title={m.description}
          aria-pressed={module === m.id}
          className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
            module === m.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
          }`}
        >
          {m.label}
        </button>
      ))}
    </nav>
  );
}

export function Header() {
  const { resolvedTheme, setTheme } = useTheme();
  const { setPaletteOpen, toggleLeft } = useUi();
  return (
    <header className="z-30 flex h-12 shrink-0 items-center gap-1 border-b bg-card px-2 md:gap-3 md:px-3">
      <Button variant="ghost" size="icon" aria-label="Afficher/masquer le panneau" title="Afficher/masquer le panneau" onClick={toggleLeft}>
        <PanelLeft />
      </Button>
      <Link href="/carte" aria-label="Carte Conforva" className="flex shrink-0">
        <span className="max-md:hidden"><Logo /></span>
        <LogoMark className="md:hidden" />
      </Link>
      <Modules className="ml-2 max-md:hidden" />
      <div className="ml-auto flex min-w-0 items-center md:gap-1">
        <Button variant="outline" size="sm" onClick={() => setPaletteOpen(true)} className="hidden gap-1.5 text-muted-foreground sm:inline-flex">
          <Command className="size-3.5" /> K
        </Button>
        <Button asChild variant="ghost" size="icon" aria-label="Études de zone" title="Études de zone">
          <Link href="/etudes"><BarChart3 /></Link>
        </Button>
        <Button asChild variant="ghost" size="icon" aria-label="Études de faisabilité" title="Études de faisabilité">
          <Link href="/faisabilite"><DraftingCompass /></Link>
        </Button>
        <Button asChild variant="ghost" size="icon" aria-label="Connecter Claude" title="Connecter Claude">
          <Link href="/claude"><Sparkles /></Link>
        </Button>
        <Button asChild variant="ghost" size="icon" aria-label="Courriers" title="Courriers">
          <Link href="/courriers"><Mail /></Link>
        </Button>
        <Button asChild variant="ghost" size="icon" aria-label="CRM" title="CRM">
          <Link href="/crm"><KanbanSquare /></Link>
        </Button>
        <Button asChild variant="ghost" size="icon" aria-label="Mon compte" title="Mon compte">
          <Link href="/compte"><UserRound /></Link>
        </Button>
        <Button variant="ghost" size="icon" aria-label="Changer de thème" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          <Sun className="hidden size-4 dark:block" />
          <Moon className="size-4 dark:hidden" />
        </Button>
      </div>
    </header>
  );
}
