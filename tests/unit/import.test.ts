import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { arrondissementFromAddress, mapAgrement, parseNumber, parsePositionsCsv, parseSheet } from "../../src/lib/import/sheet";

test("missing markers and spaces inside numbers", () => {
  for (const v of ["", "n.a.", "n.d.", "à renseigner", "  "]) assert.equal(parseNumber(v), null);
  assert.equal(parseNumber("1 234"), 1234);
  assert.equal(parseNumber("1 234"), 1234);
  const bad: string[] = [];
  assert.equal(parseNumber("12a", (r) => bad.push(r)), null);
  assert.deepEqual(bad, ["12a"]);
});

test("agrément mapping", () => {
  assert.equal(mapAgrement("Public", "Définitif"), "public");
  assert.equal(mapAgrement("Privé", "Définitif"), "agree");
  assert.equal(mapAgrement("Privé", "Provisoire"), "agree");
  assert.equal(mapAgrement("Privé", "Candidat"), "en_cours");
  assert.equal(mapAgrement("Privé", "Non agréé"), "non_agree");
  assert.equal(mapAgrement("Privé", ""), "non_renseigne");
});

test("arrondissement only when the address names it", () => {
  assert.equal(arrondissementFromAddress("Arrondissement 8 - Quartier Nsangamani"), 8);
  assert.equal(arrondissementFromAddress("Rue X, Talangaï"), 6);
  assert.equal(arrondissementFromAddress("12 rue Mbochi"), null);
});

test("the real sheet: 64 schools, 8 public, 44 placed, both Camara Laye kept", () => {
  const values = JSON.parse(readFileSync("data/raw_sheet.json", "utf8")).values;
  const pos = parsePositionsCsv(readFileSync("data/positions.csv", "utf8"));
  const { schools, infrastructureTypes } = parseSheet(values, pos);
  assert.equal(schools.length, 64);
  assert.equal(schools.filter((s) => s.agrement === "public").length, 8);
  assert.equal(schools.filter((s) => s.nature === "Privé").length, 56);
  assert.equal(schools.filter((s) => s.position).length, 44);
  assert.equal(schools.filter((s) => s.position?.precision === "rue").length, 18);
  assert.equal(infrastructureTypes.length, 13);
  assert.equal(schools.filter((s) => /camara laye/i.test(s.name)).length, 2);
  assert.equal(new Set(schools.map((s) => s.slug)).size, 64);
  const lycees = schools.filter((s) => s.cycles.includes("Lycée"));
  assert.ok(lycees.every((s) => s.levels.includes("LET")));
  assert.ok(schools.every((s) => !s.arrondissementInferred || s.position));
});
