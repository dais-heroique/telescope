import { EDITEUR } from "@/config/site";
import { createToken, type Account } from "./accounts";

/**
 * Envoi d'e-mails par Brevo (gratuit jusqu'à 300 par jour, sans nom de domaine). Variables : BREVO_API_KEY et MAIL_FROM (adresse
 * validée chez Brevo). Sans elles, le site fonctionne : les comptes s'ouvrent sans confirmation et « mot de passe oublié » est indisponible.
 */
export const mailEnabled = () => Boolean(process.env.BREVO_API_KEY && process.env.MAIL_FROM);

// Adresse fixe : ne jamais la déduire de la requête (un lien de réinitialisation pourrait pointer vers un autre site)
const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

async function send(to: string, subject: string, lines: string[], action?: { label: string; url: string }, footer = "") {
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:32px 16px;background:#f6f7f9;font-family:Helvetica,Arial,sans-serif;color:#0d1626">
<div style="max-width:480px;margin:0 auto;background:#fff;border:1px solid #dde2ea;border-radius:12px;padding:28px">
<p style="margin:0 0 20px;font-weight:700;font-size:20px">Conforva</p>
${lines.map((l) => `<p style="margin:0 0 14px;line-height:1.55">${esc(l)}</p>`).join("")}
${action ? `<p style="margin:22px 0"><a href="${esc(action.url)}" style="background:#0f3d2e;color:#fff;text-decoration:none;padding:12px 18px;border-radius:8px;display:inline-block">${esc(action.label)}</a></p>` : ""}
${footer ? `<p style="margin:20px 0 0;font-size:13px;line-height:1.5;color:#586377">${esc(footer)}</p>` : ""}
</div></body></html>`;
  const text = [...lines, action ? `${action.label} : ${action.url}` : "", footer].filter(Boolean).join("\n\n");
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { "api-key": process.env.BREVO_API_KEY!, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ sender: { name: "Conforva", email: process.env.MAIL_FROM }, replyTo: EDITEUR.email ? { name: "Conforva", email: EDITEUR.email } : undefined, to: [{ email: to }], subject, htmlContent: html, textContent: text }),
  });
  if (!res.ok) throw new Error(`e-mail refusé par Brevo : HTTP ${res.status}`);
}

/** `false` si l'envoi a échoué (l'appelant propose alors de réessayer). */
const attempt = async (p: Promise<void>) =>
  p.then(() => true).catch((e) => {
    console.error("[mail]", e instanceof Error ? e.message : e);
    return false;
  });

export const sendVerification = async (a: Account) =>
  attempt(send(a.email, "Confirmez votre adresse e-mail", ["Bonjour,", "Il reste une étape pour ouvrir votre compte Conforva : confirmer votre adresse e-mail."], { label: "Confirmer mon adresse", url: `${siteUrl()}/verifier-email?token=${await createToken(a.id, "verify", 86400)}` }, "Ce lien est valable 24 heures. Si vous n'avez pas créé de compte, ignorez ce message."));

export const sendReset = async (a: Account) =>
  attempt(send(a.email, "Choisir un nouveau mot de passe", ["Bonjour,", "Vous avez demandé à changer le mot de passe de votre compte Conforva."], { label: "Choisir un nouveau mot de passe", url: `${siteUrl()}/reinitialiser?token=${await createToken(a.id, "reset", 3600)}` }, "Ce lien est valable 1 heure. Si vous n'avez rien demandé, ignorez ce message : votre mot de passe ne change pas."));

export const sendAlreadyRegistered = (a: Account) =>
  attempt(send(a.email, "Vous avez déjà un compte Conforva", ["Bonjour,", "Quelqu'un vient de demander un compte Conforva avec cette adresse, mais vous en avez déjà un."], { label: "Se connecter", url: `${siteUrl()}/login` }, "Si ce n'était pas vous, ignorez ce message."));

export const sendPasswordChanged = (a: Account) =>
  attempt(send(a.email, "Votre mot de passe a été changé", ["Bonjour,", "Le mot de passe de votre compte Conforva vient d'être changé et vos autres appareils ont été déconnectés."], { label: "Ce n'était pas moi", url: `${siteUrl()}/mot-de-passe-oublie` }));
