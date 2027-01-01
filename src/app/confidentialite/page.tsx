import type { Metadata } from "next";
import { PageTexte } from "@/components/accueil/Cadre";
import { EDITEUR } from "@/config/site";

export const metadata: Metadata = { title: "Confidentialité" };

export default function Page() {
  return (
    <PageTexte title="Confidentialité">
      <h2>Ce que nous gardons sur vous</h2>
      <ul>
        <li>Votre adresse e-mail, votre nom si vous l&apos;indiquez, et une empreinte de votre mot de passe. Le mot de passe lui-même n&apos;est jamais enregistré.</li>
        <li>Ce que vous créez dans Conforva : biens suivis, contacts, notes, tâches, études de faisabilité, modèles de courrier et historique des envois. Les autres comptes n&apos;y ont pas accès.</li>
        <li>Votre offre et son état (active, arrêtée), avec votre numéro de client chez Stripe.</li>
        <li>Le nombre de tentatives de connexion, sous une forme qui ne permet pas de lire votre adresse IP.</li>
      </ul>
      <p>Ces informations servent à faire fonctionner votre compte. Elles ne sont ni vendues ni utilisées pour de la publicité.</p>
      <h2>Cookies et mesure d&apos;audience</h2>
      <p>Un seul cookie est utilisé, pour vous garder connecté pendant 60 jours. Les visites sont comptées par Vercel Web Analytics, sans cookie, et sans les paramètres des adresses visitées.</p>
      <h2>Qui les traite pour nous</h2>
      <ul>
        <li>Vercel, pour l&apos;hébergement du site.</li>
        <li>Turso, pour la base de données des comptes, située aux États-Unis.</li>
        <li>Stripe, pour les paiements. Votre numéro de carte est saisi chez Stripe et n&apos;arrive jamais jusqu&apos;à nous.</li>
        <li>Resend, aux États-Unis, pour les e-mails de votre compte.</li>
        <li>Anthropic, aux États-Unis, si vous connectez vous-même Claude à Conforva, ou pour préparer une étude de faisabilité. L&apos;étude transmet le terrain, son adresse, les règles d&apos;urbanisme et vos souhaits, jamais votre nom ni votre e-mail.</li>
      </ul>
      <h2>Durée et droits</h2>
      <p>Vos données sont gardées tant que votre compte existe. Vous pouvez le supprimer à tout moment depuis la page « Mon compte » : le compte et tout ce qu&apos;il contient sont alors effacés, et l&apos;abonnement est arrêté. Stripe conserve les factures pendant la durée fixée par la loi.</p>
      <p>{EDITEUR.email ? <>Pour consulter ou corriger vos données, écrivez à <a href={`mailto:${EDITEUR.email}`}>{EDITEUR.email}</a>. </> : null}Vous pouvez aussi saisir la <a href="https://www.cnil.fr">CNIL</a>.</p>
      <h2>Personnes citées dans les données immobilières</h2>
      <p>Conforva n&apos;affiche pas le nom des propriétaires particuliers. Seuls apparaissent les sociétés et organismes, d&apos;après un fichier publié par l&apos;administration fiscale.</p>
      <p>Pour une société, la fiche montre aussi ses dirigeants et ses annonces légales, tels que les publient l&apos;annuaire des entreprises de l&apos;État et le BODACC. Ces noms sont lus au moment de l&apos;affichage : nous ne les enregistrons pas et ils ne figurent dans aucun export.</p>
    </PageTexte>
  );
}
