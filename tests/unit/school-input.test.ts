import { test } from "node:test";
import assert from "node:assert/strict";
import { isApproximate, schoolInputSchema } from "../../src/lib/school-input";
import { ecarter } from "../../src/lib/points";
import { distanceMetres } from "../../src/lib/stats";

const base = { name: "Lycée Test", nature: "Privé", agrement: "agree", departement: "Brazzaville" };

test("valid minimal school", () => {
  const r = schoolInputSchema.parse(base);
  assert.equal(r.address, null);
  assert.deepEqual(r.phones, []);
});

test("part greater than total is refused", () => {
  const r = schoolInputSchema.safeParse({ ...base, headcount: { studentsTotal: 10, studentsGirls: 12 } });
  assert.equal(r.success, false);
});

test("phone format", () => {
  assert.ok(schoolInputSchema.safeParse({ ...base, phones: ["06 612 34 56"] }).success);
  assert.equal(schoolInputSchema.safeParse({ ...base, phones: ["12"] }).success, false);
});

test("a GPS position is not approximate; other precisions are", () => {
  assert.equal(isApproximate("gps"), false);
  assert.equal(isApproximate("manual"), true);
  assert.equal(isApproximate("quartier"), true);
});

test("schools on the same point are spread about 70 m apart", () => {
  const pts = ecarter([{ lat: -4.26, lng: 15.24 }, { lat: -4.26, lng: 15.24 }, { lat: -4.25, lng: 15.24 }]);
  const d = distanceMetres([pts[0].lat, pts[0].lng], [pts[1].lat, pts[1].lng]);
  assert.ok(d > 65 && d < 75, `distance ${d}`);
  assert.equal(pts[2].lat, -4.25);
});
