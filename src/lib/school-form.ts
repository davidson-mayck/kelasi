import type { SchoolFormValues } from "@/components/admin/SchoolForm";
import type { Etablissement } from "./types";

const s = (x: unknown) => (x == null ? "" : String(x));

export function formValues(e: Etablissement | null, departement = ""): SchoolFormValues {
  const exams: Record<string, string> = {};
  for (const [exam, lines] of Object.entries(e?.examens ?? {}))
    for (const l of lines) {
      exams[`${exam}|${l.annee}|registered`] = s(l.inscrits);
      exams[`${exam}|${l.annee}|registeredGirls`] = s(l.inscritesF);
      exams[`${exam}|${l.annee}|passed`] = s(l.admis);
      exams[`${exam}|${l.annee}|passedGirls`] = s(l.admisesF);
    }
  return {
    name: e?.nom ?? "",
    acronym: s(e?.sigle),
    nature: e?.nature ?? "Privé",
    agrement: e?.agrement ?? "non_renseigne",
    agrementDetail: s(e?.agrementDetail),
    arreteNumber: s(e?.arrete?.numero),
    arreteDate: s(e?.arrete?.date),
    conventionnement: s(e?.conventionnement),
    departement: e?.departement ?? departement,
    arrondissement: s(e?.arrondissement),
    address: s(e?.adresse),
    phones: (e?.telephones ?? []).join(" / "),
    email: s(e?.email),
    hours: s(e?.horaires),
    capacity: s(e?.capacite),
    levels: e?.niveaux ?? [],
    lyceeLevels: s(e?.lycee?.niveaux),
    lyceeSeries: (e?.lycee?.series ?? []).join(", "),
    collegeLevels: s(e?.college?.niveaux),
    collegeFilieres: s(e?.college?.filieres),
    source: s(e?.source),
    headcount: {
      studentsTotal: s(e?.eleves.total),
      studentsGirls: s(e?.eleves.filles),
      teachersTotal: s(e?.enseignants.total),
      teachersWomen: s(e?.enseignants.femmes),
      adminTotal: s(e?.administratif.total),
      adminWomen: s(e?.administratif.femmes),
    },
    infrastructure: Object.fromEntries(Object.entries(e?.infrastructures ?? {}).map(([k, v]) => [k, s(v)])),
    exams,
  };
}
