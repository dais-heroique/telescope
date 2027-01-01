"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { nomCourt } from "@/lib/auth/rules";
import { crm, useCrmMutation, useLeadNotes } from "./hooks";

export function NotesBlock({ leadId }: { leadId: string }) {
  const [note, setNote] = useState("");
  const { data } = useLeadNotes(leadId);
  const add = useCrmMutation((b: string) => crm.addNote(leadId, b));
  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold">Notes</h3>
      <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (note.trim() && !add.isPending) add.mutate(note, { onSuccess: () => setNote("") }); }}>
        <Input className="h-8 text-xs" placeholder="Ajouter une note…" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button size="sm" type="submit">Ajouter</Button>
      </form>
      <ul className="mt-2 space-y-1.5 text-xs">{data?.map((n) => <li key={n.id} className="rounded border p-2"><p className="whitespace-pre-line">{n.body}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{nomCourt(n.author)} · {new Date(n.createdAt * 1000).toLocaleString("fr-FR")}</p></li>)}</ul>
    </section>
  );
}
