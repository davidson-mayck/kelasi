import { test } from "node:test";
import assert from "node:assert/strict";
import { correspond, distanceMetres, formatDistance, indicateurs, moyenneParAnnee, normaliser, taux } from "../../src/lib/stats";

const base = {
  sigle: null, nature: "Public", agrement: "public", agrementDetail: null, conventionnement: null,
  departement: "Brazzaville", arrondissement: null, adresse: null, telephones: [], email: null,
  niveaux: ["LET"], cycles: "Lycée", lycee: { niveaux: null, series: [] }, college: null, source: null,
  administratif: { total: null, femmes: null }, capacite: null, infrastructures: {}, position: null,
};
const ecole = (slug: string, o: Record<string, unknown>) => ({ ...base, slug, nom: slug, ...o }) as any;

test("la recherche ignore les accents et la casse", () => {
  const e = ecole("x", { nom: "LYCÉE TECHNIQUE", lycee: { niveaux: null, series: ["F3", "G2"] } });
  assert.equal(normaliser("LYCÉE d’État"), "lycee d etat");
  assert.ok(correspond(e, "lycee"));
  assert.ok(correspond(e, "technique f3"));
  assert.ok(!correspond(e, "bacongo"));
});

test("un taux incohérent (part > total) est rejeté", () => {
  assert.equal(taux(69, 34), null);
  assert.equal(taux(5, 10), 0.5);
  assert.equal(taux(1, 0), null);
});

test("la part des filles ne porte que sur les établissements qui la renseignent", () => {
  const liste = [
    ecole("a", { eleves: { total: 100, filles: 50 }, enseignants: { total: 10, femmes: 2 }, examens: {} }),
    ecole("b", { eleves: { total: 900, filles: null }, enseignants: { total: 30, femmes: 5 }, examens: {} }),
  ];
  const k = indicateurs(liste);
  assert.equal(k.eleves, 1000);
  assert.equal(k.partFilles, 0.5);
  assert.equal(k.fillesCouverture, 1);
  assert.equal(k.elevesParEnseignant, 25);
});

test("le taux d'admission utilise la dernière session et compte la couverture", () => {
  const ex = (annee: string, inscrits: number | null, admis: number | null) => ({ annee, inscrits, admis, inscritesF: null, admisesF: null });
  const liste = [
    ecole("a", { eleves: { total: 1, filles: null }, enseignants: { total: 1, femmes: null }, examens: { BAC: [ex("2024-2025", 10, 5), ex("2025-2026", 100, 40)] } }),
    ecole("b", { eleves: { total: 1, filles: null }, enseignants: { total: 1, femmes: null }, examens: { BAC: [ex("2025-2026", 100, 60)] } }),
    ecole("c", { eleves: { total: 1, filles: null }, enseignants: { total: 1, femmes: null }, examens: {} }),
  ];
  const k = indicateurs(liste);
  assert.equal(k.anneeAdmission, "2025-2026");
  assert.equal(k.tauxAdmission, 0.5);
  assert.equal(k.admissionCouverture, 2);
  assert.deepEqual(moyenneParAnnee(liste, "BAC"), { "2024-2025": 0.5, "2025-2026": 0.5 });
});

test("distance et format", () => {
  const d = distanceMetres([-4.2634, 15.2429], [-4.2734, 15.2429]);
  assert.ok(d > 1100 && d < 1120);
  assert.equal(formatDistance(850), "850 m");
  assert.equal(formatDistance(4200), "4,2 km");
});
