/** The editable school record (DSFD §4.3), shared by the back-office form and contribution forms. */
import { z } from "zod";
import { DEPARTEMENTS, NIVEAUX } from "./config";

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères au maximum.`)
    .nullish()
    .transform((v) => (v ? v : null));
const optInt = (label: string) =>
  z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v, ctx) => {
      if (v === null || v === undefined || v === "") return null;
      const n = typeof v === "number" ? v : Number(String(v).replace(/[\s  ]/g, ""));
      if (!Number.isInteger(n) || n < 0 || n > 1_000_000) {
        ctx.addIssue({ code: "custom", message: `${label} : nombre entier positif attendu.` });
        return z.NEVER;
      }
      return n;
    });

export const PHONE_RE = /^0[1-9](?:[ .]?\d){7}$/;
export const AGREMENTS = ["public", "agree", "en_cours", "non_agree", "non_renseigne"] as const;
export const EXAMS = ["BAC Technique", "BET"] as const;
export const EXAM_SESSIONS = ["2021-2022", "2022-2023", "2023-2024", "2024-2025", "2025-2026"] as const;

const part = (a: number | null, b: number | null) => a == null || b == null || a <= b;

export const headcountSchema = z
  .object({
    schoolYear: z.string().regex(/^\d{4}-\d{4}$/).default("2025-2026"),
    studentsTotal: optInt("Élèves"),
    studentsGirls: optInt("Filles"),
    teachersTotal: optInt("Enseignants"),
    teachersWomen: optInt("Enseignantes"),
    adminTotal: optInt("Personnel administratif"),
    adminWomen: optInt("Personnel administratif (femmes)"),
  })
  .refine((h) => part(h.studentsGirls, h.studentsTotal), { message: "Le nombre de filles dépasse le total des élèves.", path: ["studentsGirls"] })
  .refine((h) => part(h.teachersWomen, h.teachersTotal), { message: "Le nombre d'enseignantes dépasse le total des enseignants.", path: ["teachersWomen"] })
  .refine((h) => part(h.adminWomen, h.adminTotal), { message: "Le nombre de femmes dépasse le total du personnel administratif.", path: ["adminWomen"] });

export const examSchema = z
  .object({
    exam: z.enum(EXAMS),
    session: z.enum(EXAM_SESSIONS),
    registered: optInt("Inscrits"),
    registeredGirls: optInt("Inscrites"),
    passed: optInt("Admis"),
    passedGirls: optInt("Admises"),
  })
  .refine((e) => part(e.passed, e.registered), { message: "Plus d'admis que d'inscrits.", path: ["passed"] })
  .refine((e) => part(e.registeredGirls, e.registered), { message: "Plus d'inscrites que d'inscrits.", path: ["registeredGirls"] })
  .refine((e) => part(e.passedGirls, e.passed), { message: "Plus d'admises que d'admis.", path: ["passedGirls"] });

export const schoolInputSchema = z.object({
  name: z.string().trim().min(3, "Le nom doit contenir au moins 3 caractères.").max(200),
  acronym: opt(40),
  nature: z.enum(["Public", "Privé"]),
  agrement: z.enum(AGREMENTS),
  agrementDetail: opt(40),
  arreteNumber: opt(80),
  arreteDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date au format AAAA-MM-JJ.")
    .nullish()
    .or(z.literal(""))
    .transform((v) => v || null),
  conventionnement: opt(80),
  departement: z.enum(DEPARTEMENTS, { message: "Choisissez un département." }),
  arrondissement: z
    .union([z.number().int().min(1).max(9), z.null(), z.literal(""), z.string().regex(/^[1-9]$/)])
    .nullish()
    .transform((v) => (v === "" || v == null ? null : Number(v))),
  address: opt(300),
  phones: z.array(z.string().trim().regex(PHONE_RE, "Téléphone : 9 chiffres commençant par 0 (ex. 06 123 45 67).")).max(5).default([]),
  email: z
    .email("Adresse e-mail invalide.")
    .nullish()
    .or(z.literal(""))
    .transform((v) => v || null),
  hours: opt(200),
  capacity: optInt("Capacité"),
  levels: z.array(z.enum(NIVEAUX as [string, ...string[]])).default([]),
  lyceeLevels: opt(200),
  lyceeSeries: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  collegeLevels: opt(200),
  collegeFilieres: opt(300),
  source: opt(200),
  headcount: headcountSchema.nullish(),
  infrastructure: z.record(z.string().max(80), optInt("Infrastructure")).default({}),
  exams: z.array(examSchema).max(20).default([]),
});

export type SchoolInput = z.infer<typeof schoolInputSchema>;

export function cyclesFromLevels(levels: string[]): string {
  const c: string[] = [];
  if (levels.some((l) => l === "LET" || l === "LEG")) c.push("Lycée");
  if (levels.some((l) => l === "CET" || l === "CEG")) c.push("Collège");
  return c.join(", ");
}

export const positionInputSchema = z.object({
  lat: z.number().min(-5.2).max(3.8, "Position hors du Congo."),
  lng: z.number().min(11).max(18.8, "Position hors du Congo."),
  precision: z.enum(["gps", "rue", "quartier", "manual"]),
  source: opt(200),
});
export type PositionInput = z.infer<typeof positionInputSchema>;

/** A GPS reading clears the approximate flag; every other precision keeps it. */
export const isApproximate = (precision: PositionInput["precision"]) => precision !== "gps";
