# Conforva

Prospection immobilière sur les données publiques françaises (cadastre, ventes, DPE, urbanisme, sociétés propriétaires).

- **Données** : un jeu de fichiers par département dans les releases GitHub (`.github/workflows/build-data.yml`).
- **Comptes** : e-mail + mot de passe (`src/lib/server/accounts.ts`), ou code d'accès commun. Chaque compte a son propre CRM et ses courriers : toute requête filtre sur `owner`.
- **Page d'accueil** : le plan vient d'un vrai quartier (`scripts/accueil/plan.mts`).

Variables d'environnement : `AUTH_SECRET`, `ACCESS_CODE`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `NEXT_PUBLIC_SITE_URL`, et pour les e-mails `RESEND_API_KEY` (expéditeur : `MAIL_FROM`, `noreply@conforva.com` par défaut). Sans cette clé, les comptes s'ouvrent sans confirmation et « mot de passe oublié » est indisponible.

- **Paiement** : `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET`. Le site crée lui-même ses offres dans Stripe ; les prix sont dans `src/config/offres.ts`. Sans ces clés, rien n'est vendu.
- **Études de faisabilité** : `ANTHROPIC_API_KEY`. Chaque étude est facturée par Anthropic ; sans crédit, elle s'arrête avec un message.

Changer `ACCESS_CODE` ferme aussitôt toutes les sessions ouvertes avec l'ancien code.

Vérifications : `npm run typecheck`, `npm run lint`, `npm test`, `npm run e2e` (le navigateur a besoin d'`ACCESS_CODE`).

Avant toute vente : remplir l'éditeur dans `src/config/site.ts`.
