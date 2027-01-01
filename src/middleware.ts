import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const PUBLIC = ["/", "/login", "/inscription", "/mot-de-passe-oublie", "/reinitialiser", "/verifier-email", "/confidentialite", "/mentions-legales", "/robots.txt", "/manifest.webmanifest", "/sitemap.xml", "/oauth/authorize"];
// Comptes, connecteur Claude et messages de Stripe : ces routes se protègent elles-mêmes (session, jeton Bearer ou signature) et doivent être joignables sans cookie de session
const PUBLIC_PREFIX = ["/accueil/", "/logo/", "/api/auth/", "/.well-known/", "/api/oauth/", "/api/mcp", "/api/stripe/"];

/** Protège tout le site : session JWT signée (cookie). L'existence du compte et l'annulation des sessions sont vérifiées côté serveur (getUser). */
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (PUBLIC.some((p) => path === p) || PUBLIC_PREFIX.some((p) => path.startsWith(p))) return NextResponse.next();

  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    // Développement local sans AUTH_SECRET : accès libre. En production : fermé.
    if (process.env.NODE_ENV !== "production") return NextResponse.next();
    return new NextResponse("AUTH_SECRET non configuré", { status: 503 });
  }
  const token = req.cookies.get("conforva_session")?.value;
  let ok = false;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
      ok = !payload.purpose; // un jeton du connecteur Claude n'ouvre pas le site
    } catch {
      ok = false;
    }
  }
  if (ok) return NextResponse.next();
  if (path.startsWith("/api/")) return NextResponse.json({ error: "Votre session est terminée. Reconnectez-vous." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(path + req.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|_vercel/|favicon.ico|icon.svg|apple-icon.png).*)"],
};
