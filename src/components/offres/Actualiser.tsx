"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Recharge la page toutes les 3 s pendant une minute, le temps que la banque confirme le paiement. */
export function Actualiser() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const t = setInterval(() => (++n > 20 ? clearInterval(t) : router.refresh()), 3000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
