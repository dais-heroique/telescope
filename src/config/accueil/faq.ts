import { ESSAI_JOURS } from "@/config/offres";

/** Questions de la page d'accueil, reprises telles quelles dans les données structurées lues par les moteurs de recherche. */
export const FAQ: readonly (readonly [question: string, reponse: string])[] = [
  ["Comment trouver le propriétaire d'une parcelle ?", "Cliquez sur la parcelle. Si elle appartient à une société, une SCI, une commune ou un bailleur social, son nom et son numéro SIREN s'affichent. Le nom d'un particulier n'est pas une donnée publique : il faut le demander à la mairie ou au service du cadastre."],
  ["D'où viennent les données ?", "De sources publiques : le cadastre et les ventes DVF (DGFiP), les diagnostics de performance énergétique (ADEME), les plans locaux d'urbanisme (Géoportail de l'urbanisme), les permis de construire (Sitadel) et le registre des copropriétés (Anah)."],
  ["Toute la France est-elle couverte ?", "Oui, métropole et outre-mer. Seule exception : l'État ne publie pas les ventes DVF en Moselle, dans le Bas-Rhin, dans le Haut-Rhin et à Mayotte. Le nombre de départements accessibles dépend de votre offre."],
  ["Comment savoir si un terrain est constructible ou divisible ?", "La fiche de la parcelle indique sa zone PLU, et un filtre repère les maisons dont le jardin pourrait former un lot à bâtir. Avant d'acheter, demandez un certificat d'urbanisme à la mairie : c'est elle qui a le dernier mot."],
  ["L'étude de faisabilité remplace-t-elle un architecte ?", "Non. Elle est produite par une intelligence artificielle à partir du règlement du PLU et sert à trier les terrains avant d'engager des frais. Le projet et le permis de construire restent l'affaire d'un architecte et de la mairie."],
  ["Puis-je arrêter quand je veux ?", `Oui, l'abonnement est mensuel et sans engagement. L'essai dure ${ESSAI_JOURS} jours : si vous l'annulez avant la fin, rien n'est prélevé.`],
];
