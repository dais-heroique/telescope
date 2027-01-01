import { z } from "zod";
import { ACCESS_USER } from "@/lib/auth/rules";

/** Adresse d'une personne du CRM. L'espace commun du code d'accès n'a pas de véritable adresse e-mail. */
export const ADRESSE = z.union([z.string().email(), z.literal(ACCESS_USER)]);
