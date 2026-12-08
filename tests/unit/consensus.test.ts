import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agrees,
  evaluateAll,
  evaluateGroup,
  groupContributions,
  listOverlap,
  normalizeText,
  textSimilarity,
  type Contribution,
  type ConsensusRule,
} from "../../src/lib/consensus";

const RULE: ConsensusRule = { minMatches: 5, threshold: 90, positionToleranceM: 50, numberTolerancePct: 10, requiredFields: ["name", "address", "levels", "position"] };
const BASE = { lat: -4.2634, lng: 15.2429 };

// ~1.1 m per 0.00001° of latitude: small jitter well inside 50 m.
function sub(i: number, over: Record<string, unknown> = {}, schoolId: string | null = "s1"): Contribution {
  return {
    id: `c${i}`,
    schoolId,
    createdAt: i,
    values: {
      name: i % 2 ? "C S La Réussite" : "Complexe scolaire LA REUSSITE",
      address: i % 2 ? "12 av. de la Paix, Moungali" : "12 avenue de la Paix Moungali",
      levels: ["Primaire", "CEG"],
      lat: BASE.lat + i * 0.00002,
      lng: BASE.lng - i * 0.00002,
      ...over,
    },
  };
}

test("normalisation: case, accents, punctuation and abbreviations", () => {
  assert.equal(normalizeText("C.S. La Réussite"), "complexe scolaire la reussite");
  assert.equal(normalizeText("GS  Saint-Jean"), "groupe scolaire saint jean");
  assert.equal(normalizeText("G S Saint Jean"), "groupe scolaire saint jean");
  assert.equal(normalizeText("E.P. Mbama"), "ecole primaire mbama");
  assert.equal(normalizeText("12 Av. de la Paix"), "12 avenue de la paix");
  assert.equal(normalizeText("ÉCOLE d’État"), "ecole d etat");
});

test("text similarity takes the better of Levenshtein and word overlap", () => {
  assert.equal(textSimilarity("CS La Réussite", "Complexe scolaire la reussite"), 1);
  assert.ok(textSimilarity("Lycée Savorgnan", "Lycee Savorgnan de Brazza") >= 0.6);
  assert.ok(textSimilarity("Lycée Chaminade", "Collège Javouhey") < 0.5);
});

test("list overlap", () => {
  assert.equal(listOverlap(["LET", "CET"], ["cet", "let"]), 1);
  assert.equal(listOverlap(["LET"], ["LET", "CET"]), 0.5);
  assert.equal(listOverlap(["06 612 34 56"], ["066123456"]), 1);
});

test("4 matching submissions: no consensus with the default rule", () => {
  const r = evaluateGroup([1, 2, 3, 4].map((i) => sub(i)), RULE);
  assert.equal(r.reached, false);
  assert.equal(r.memberIds.length, 4);
});

test("5 matching submissions: consensus, consolidated record", () => {
  const r = evaluateGroup([1, 2, 3, 4, 5].map((i) => sub(i)), RULE);
  assert.equal(r.reached, true);
  assert.equal(r.memberIds.length, 5);
  assert.ok(typeof r.consolidated.lat === "number");
  assert.deepEqual(r.consolidated.levels, ["Primaire", "CEG"]);
  assert.equal(normalizeText(r.consolidated.name), "complexe scolaire la reussite");
  assert.deepEqual(r.unresolved, []);
});

test("5 submissions with one far position: no consensus", () => {
  const list = [1, 2, 3, 4].map((i) => sub(i));
  list.push(sub(5, { lat: BASE.lat + 0.01, lng: BASE.lng })); // ~1.1 km away
  const r = evaluateGroup(list, RULE);
  assert.equal(r.reached, false);
  assert.ok(!r.memberIds.includes("c5"));
});

test("6 submissions, one far: consensus without the outlier; median position kept", () => {
  const list = [1, 2, 3, 4, 5].map((i) => sub(i));
  list.push(sub(6, { lat: BASE.lat + 0.01 }));
  const r = evaluateGroup(list, RULE);
  assert.equal(r.reached, true);
  assert.equal(r.memberIds.length, 5);
  assert.ok(Math.abs((r.consolidated.lat as number) - BASE.lat) < 0.001);
});

test("rule changed between submissions: undecided ones are re-evaluated with the current rule", () => {
  const list = [1, 2, 3].map((i) => sub(i));
  assert.equal(evaluateAll(list, RULE)[0].result.reached, false);
  const relaxed = { ...RULE, minMatches: 3 };
  assert.equal(evaluateAll(list, relaxed)[0].result.reached, true);
  const stricter = { ...RULE, minMatches: 3, positionToleranceM: 1 };
  assert.equal(evaluateAll(list, stricter)[0].result.reached, false);
});

test("a field without enough agreement is left unresolved", () => {
  const list = [1, 2, 3, 4, 5].map((i) => sub(i, { phones: [i < 3 ? "06 111 11 11" : "05 222 22 22"] }));
  const r = evaluateGroup(list, RULE);
  assert.equal(r.reached, true);
  assert.ok(r.unresolved.includes("phones"));
  assert.equal(r.consolidated.phones, undefined);
});

test("numbers agree within the tolerance", () => {
  const rule = { ...RULE, requiredFields: ["name", "studentsTotal"] };
  assert.ok(agrees({ name: "A", studentsTotal: 100 }, { name: "A", studentsTotal: 109 }, rule, null));
  assert.ok(!agrees({ name: "A", studentsTotal: 100 }, { name: "A", studentsTotal: 120 }, rule, null));
});

test("missing schools are grouped by name and 200 m", () => {
  const a = sub(1, {}, null);
  const b = sub(2, {}, null);
  const far = sub(3, { lat: BASE.lat + 0.005 }, null); // ~550 m
  const other = sub(4, { name: "Lycée Thomas Sankara" }, null);
  const groups = groupContributions([a, b, far, other], RULE);
  assert.equal(groups.length, 3);
  assert.deepEqual(groups[0].map((c) => c.id), ["c1", "c2"]);
});
