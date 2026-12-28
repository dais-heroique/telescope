import { NextResponse, type NextRequest } from "next/server";
import { compteDuClient, synchroniser } from "@/lib/server/abonnement";
import { signatureOk } from "@/lib/server/stripe";

export const runtime = "nodejs";

/** Message de Stripe (paiement, résiliation…) : on ne se fie qu'au numéro de client, puis on relit l'abonnement chez Stripe. */
export async function POST(req: NextRequest) {
  const body = await req.text();
  if (!signatureOk(body, req.headers.get("stripe-signature"))) return NextResponse.json({ error: "signature invalide" }, { status: 400 });
  try {
    const customer = (JSON.parse(body) as { data?: { object?: { customer?: unknown } } }).data?.object?.customer;
    const compte = typeof customer === "string" ? await compteDuClient(customer) : null;
    if (compte) await synchroniser(compte.account_id);
    return NextResponse.json({ recu: true });
  } catch (e) {
    console.error("[stripe] webhook", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "à renvoyer" }, { status: 500 }); // Stripe réessaiera
  }
}
