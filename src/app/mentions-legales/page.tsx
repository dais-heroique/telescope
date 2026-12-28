import type { Metadata } from "next";
import { PageTexte } from "@/components/accueil/Cadre";
import { EDITEUR } from "@/config/site";

export const metadata: Metadata = { title: "Mentions légales" };

export default function Page() {
  return (
    <PageTexte title="Mentions légales">
      {EDITEUR.nom && (
        <>
          <h2>Éditeur</h2>
          <p>{[EDITEUR.nom, EDITEUR.statut, EDITEUR.adresse].filter(Boolean).join(", ")}</p>
        </>
      )}
      {EDITEUR.email && (
        <>
          <h2>Contact</h2>
          <p><a href={`mailto:${EDITEUR.email}`}>{EDITEUR.email}</a></p>
        </>
      )}
      <h2>Hébergement</h2>
      <p>Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis. <a href="https://vercel.com">vercel.com</a></p>
      <h2>Données immobilières</h2>
      <p>Conforva réutilise des données publiques diffusées sous Licence Ouverte : cadastre (DGFiP, Etalab), demandes de valeurs foncières (DGFiP), propriétaires personnes morales (DGFiP), diagnostics de performance énergétique (ADEME), base de données nationale des bâtiments (CSTB), plans d&apos;urbanisme (Géoportail de l&apos;urbanisme), permis de construire (SDES, Sitadel), registre des copropriétés (Anah), fond de carte (IGN).</p>
      <p>Ces données peuvent comporter des erreurs ou des retards. Elles n&apos;ont pas de valeur officielle ici : vérifiez toujours auprès de la source avant une décision. L&apos;estimation de probabilité de vente est un calcul statistique, pas un conseil.</p>
    </PageTexte>
  );
}
