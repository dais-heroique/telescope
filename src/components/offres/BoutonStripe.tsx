"use client";

import { FormError, useSubmit } from "@/components/auth/ui";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { Plan } from "@/config/offres";
import { useState } from "react";

/** Ouvre la page Stripe : paiement d'une offre, ou gestion de l'abonnement si `plan` est absent. */
export function BoutonStripe({ plan, children, ...props }: { plan?: Plan; children: React.ReactNode } & Pick<ButtonProps, "variant" | "size" | "className">) {
  const { busy, submit, error } = useSubmit();
  const [parti, setParti] = useState(false); // le bouton reste occupé pendant que Stripe s'ouvre
  return (
    <div className="space-y-2">
      <Button
        {...props}
        disabled={busy || parti}
        onClick={async () => {
          const r = await submit(plan ? "/api/abonnement" : "/api/abonnement/gestion", plan ? { plan } : undefined);
          if (!r.ok || !r.redirectTo) return;
          setParti(true);
          setTimeout(() => setParti(false), 8000); // retour arrière du navigateur
          window.location.href = r.redirectTo;
        }}
      >
        {busy || parti ? "Ouverture…" : children}
      </Button>
      <FormError>{error}</FormError>
    </div>
  );
}
