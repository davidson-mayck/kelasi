/** What a contribution form sends (all link types). Server-side validation per link type in contributions.ts. */
import { z } from "zod";
import { DEPARTEMENTS, NIVEAUX } from "./config";
import { PHONE_RE } from "./school-input";

const str = (max: number) => z.string().trim().max(max).nullish().transform((v) => v || null);
const int = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v, ctx) => {
    if (v == null || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(/\s/g, ""));
    if (!Number.isInteger(n) || n < 0 || n > 1_000_000) {
      ctx.addIssue({ code: "custom", message: "Nombre entier positif attendu." });
      return z.NEVER;
    }
    return n;
  });
const num = z.union([z.number(), z.string(), z.null()]).optional().transform((v) => (v == null || v === "" ? null : Number(v)));

export const contributionSchema = z
  .object({
    schoolId: z.union([z.uuid(), z.literal("new")]),
    name: str(200),
    acronym: str(40),
    address: str(300),
    quartier: str(120),
    departement: z.enum(DEPARTEMENTS).nullish(),
    arrondissement: int,
    phones: z.array(z.string().trim().regex(PHONE_RE, "Téléphone : 9 chiffres commençant par 0 (ex. 06 123 45 67).")).max(5).default([]),
    email: z.email("Adresse e-mail de l'établissement invalide.").nullish().or(z.literal("")).transform((v) => v || null),
    hours: str(200),
    capacity: int,
    levels: z.array(z.enum(NIVEAUX as [string, ...string[]])).max(9).default([]),
    series: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    lyceeLevels: str(200),
    collegeLevels: str(200),
    collegeFilieres: str(300),
    declaredStatus: z.enum(["public", "agree", "en_cours", "non_agree", "non_renseigne"]).nullish(),
    conventionnement: str(80),
    agrementDetail: str(40),
    arreteNumber: str(80),
    arreteDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish().or(z.literal("")).transform((v) => v || null),
    studentsTotal: int,
    studentsGirls: int,
    teachersTotal: int,
    teachersWomen: int,
    adminTotal: int,
    adminWomen: int,
    infrastructure: z.record(z.string().max(80), int).default({}),
    lat: num,
    lng: num,
    gpsAccuracy: num,
    positionMethod: z.enum(["gps", "map"]).nullish(),
    contactName: str(120),
    contactPhone: z.string().trim().regex(PHONE_RE, "Votre téléphone : 9 chiffres commençant par 0.").nullish().or(z.literal("")).transform((v) => v || null),
    contactFunction: str(120),
    contactEmail: z.email("Votre adresse e-mail est invalide.").nullish().or(z.literal("")).transform((v) => v || null),
    stamp: z.string().max(200).nullish(),
    website: z.string().max(200).nullish(), // honeypot: must stay empty
  })
  .refine((v) => (v.lat == null) === (v.lng == null), { message: "Position incomplète.", path: ["lat"] })
  .refine((v) => v.lat == null || (v.lat >= -5.2 && v.lat <= 3.8 && v.lng! >= 11 && v.lng! <= 18.8), { message: "La position doit se trouver au Congo.", path: ["lat"] })
  .refine((v) => v.studentsGirls == null || v.studentsTotal == null || v.studentsGirls <= v.studentsTotal, { message: "Le nombre de filles dépasse le total des élèves.", path: ["studentsGirls"] })
  .refine((v) => v.teachersWomen == null || v.teachersTotal == null || v.teachersWomen <= v.teachersTotal, { message: "Le nombre d'enseignantes dépasse le total.", path: ["teachersWomen"] })
  .refine((v) => v.adminWomen == null || v.adminTotal == null || v.adminWomen <= v.adminTotal, { message: "Le nombre de femmes dépasse le total du personnel administratif.", path: ["adminWomen"] });

export type ContributionInput = z.infer<typeof contributionSchema>;

/** Fields stored in submissions.payload (the proposed school values; no personal data). */
export const PAYLOAD_KEYS = [
  "name", "acronym", "address", "quartier", "departement", "arrondissement", "phones", "email", "hours", "capacity", "levels", "series",
  "lyceeLevels", "collegeLevels", "collegeFilieres", "declaredStatus", "conventionnement", "agrementDetail", "arreteNumber", "arreteDate",
  "studentsTotal", "studentsGirls", "teachersTotal", "teachersWomen", "adminTotal", "adminWomen", "infrastructure",
] as const;
