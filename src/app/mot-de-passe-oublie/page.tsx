import type { Metadata } from "next";
import { ForgotForm } from "@/components/auth/forms";
import { mailEnabled } from "@/lib/server/mailer";
import { titre } from "../fonts";

export const metadata: Metadata = { title: "Mot de passe oublié", robots: { index: false } };
export const dynamic = "force-dynamic";

export default function Page() {
  return <div className={titre.variable}><ForgotForm available={mailEnabled()} /></div>;
}
