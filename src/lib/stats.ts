// Fonctions pures, sans import de valeur : testées directement par `node --test`.
import type { Etablissement, ExamenAnnee } from "./types";

/** Recherche insensible à la casse et aux accents. */
export function normaliser(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’']/g, " ")
    .toLowerCase()
    .trim();
}

export function correspond(e: Etablissement, requete: string): boolean {
  const q = normaliser(requete);
  if (!q) return true;
  const texte = normaliser(
    [e.nom, e.sigle, e.adresse, e.lycee?.series.join(" "), e.college?.filieres, e.cycles]
      .filter(Boolean)
      .join(" "),
  );
  return q.split(/\s+/).every((mot) => texte.includes(mot));
}

/** Taux en proportion (0..1), ou null si le calcul n'a pas de sens. */
export function taux(part: number | null | undefined, total: number | null | undefined): number | null {
  if (part == null || total == null || total <= 0 || part > total) return null;
  return part / total;
}

export interface Indicateurs {
  etablissements: number;
  eleves: number;
  elevesCouverture: number;
  partFilles: number | null;
  fillesCouverture: number;
  enseignants: number;
  enseignantsCouverture: number;
  elevesParEnseignant: number | null;
  ratioCouverture: number;
  tauxAdmission: number | null;
  admissionCouverture: number;
  anneeAdmission: string | null;
}

/**
 * Chaque taux ne porte que sur les établissements qui renseignent à la fois
 * le numérateur et le dénominateur ; la couverture est toujours renvoyée.
 */
export function indicateurs(liste: Etablissement[]): Indicateurs {
  const avecEleves = liste.filter((e) => e.eleves.total != null);
  const avecFilles = avecEleves.filter((e) => e.eleves.filles != null && e.eleves.filles <= (e.eleves.total ?? 0));
  const avecEns = liste.filter((e) => e.enseignants.total != null);
  const avecRatio = liste.filter((e) => e.eleves.total != null && (e.enseignants.total ?? 0) > 0);

  const eleves = avecEleves.reduce((s, e) => s + (e.eleves.total ?? 0), 0);
  const fillesNum = avecFilles.reduce((s, e) => s + (e.eleves.filles ?? 0), 0);
  const fillesDen = avecFilles.reduce((s, e) => s + (e.eleves.total ?? 0), 0);
  const enseignants = avecEns.reduce((s, e) => s + (e.enseignants.total ?? 0), 0);
  const ratioEleves = avecRatio.reduce((s, e) => s + (e.eleves.total ?? 0), 0);
  const ratioEns = avecRatio.reduce((s, e) => s + (e.enseignants.total ?? 0), 0);

  const annee = derniereAnnee(liste);
  let inscrits = 0;
  let admis = 0;
  let couverture = 0;
  if (annee) {
    for (const e of liste) {
      let compte = false;
      for (const serie of Object.values(e.examens)) {
        const ligne = serie.find((x) => x.annee === annee);
        if (ligne && ligne.inscrits && ligne.admis != null && ligne.admis <= ligne.inscrits) {
          inscrits += ligne.inscrits;
          admis += ligne.admis;
          compte = true;
        }
      }
      if (compte) couverture++;
    }
  }

  return {
    etablissements: liste.length,
    eleves,
    elevesCouverture: avecEleves.length,
    partFilles: fillesDen > 0 ? fillesNum / fillesDen : null,
    fillesCouverture: avecFilles.length,
    enseignants,
    enseignantsCouverture: avecEns.length,
    elevesParEnseignant: ratioEns > 0 ? ratioEleves / ratioEns : null,
    ratioCouverture: avecRatio.length,
    tauxAdmission: inscrits > 0 ? admis / inscrits : null,
    admissionCouverture: couverture,
    anneeAdmission: annee,
  };
}

export function derniereAnnee(liste: Etablissement[]): string | null {
  const annees = new Set<string>();
  for (const e of liste)
    for (const serie of Object.values(e.examens))
      for (const l of serie) if (l.inscrits) annees.add(l.annee);
  return [...annees].sort().at(-1) ?? null;
}

/** Moyenne pondérée (Σ admis / Σ inscrits) d'un examen, par année, sur une liste d'établissements. */
export function moyenneParAnnee(liste: Etablissement[], examen: string): Record<string, number> {
  const acc: Record<string, { i: number; a: number }> = {};
  for (const e of liste) {
    for (const l of e.examens[examen] ?? []) {
      if (!l.inscrits || l.admis == null || l.admis > l.inscrits) continue;
      acc[l.annee] ??= { i: 0, a: 0 };
      acc[l.annee].i += l.inscrits;
      acc[l.annee].a += l.admis;
    }
  }
  return Object.fromEntries(Object.entries(acc).map(([k, v]) => [k, v.a / v.i]));
}

export function tauxExamen(l: ExamenAnnee): number | null {
  return taux(l.admis, l.inscrits);
}

/** Distance à vol d'oiseau en mètres (formule de haversine). */
export function distanceMetres(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[0] - a[0]);
  const dLng = rad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`;
}
