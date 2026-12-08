import type { PointCarte } from "@/components/Carte";
import { STATUTS } from "./config";
import { formeDe, nf, nomCourt } from "./format";
import type { Etablissement } from "./types";

const SPACING_M = 70;
const SAME_POINT_M = 5;

/**
 * Schools placed on the same point (within 5 m) are spread on a small circle so that neighbouring
 * markers sit about 70 m apart and each stays clickable. The stored positions are not changed.
 */
export function ecarter<T extends { lat: number; lng: number }>(points: T[]): T[] {
  const groups: T[][] = [];
  for (const p of points) {
    const g = groups.find((g) => metres(g[0], p) <= SAME_POINT_M);
    if (g) g.push(p);
    else groups.push([p]);
  }
  return groups.flatMap((g) => {
    if (g.length === 1) return g;
    const r = SPACING_M / 2 / Math.sin(Math.PI / g.length);
    const { lat, lng } = g[0];
    return g.map((p, i) => {
      const a = (2 * Math.PI * i) / g.length;
      const dLat = (r * Math.cos(a)) / 111_320;
      const dLng = (r * Math.sin(a)) / (111_320 * Math.cos((lat * Math.PI) / 180));
      return { ...p, lat: lat + dLat, lng: lng + dLng };
    });
  });
}

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dy = (a.lat - b.lat) * 111_320;
  const dx = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

export function versPoints(liste: Etablissement[]): PointCarte[] {
  return ecarter(
    liste
      .filter((e) => e.position)
      .map((e) => ({
        slug: e.slug,
        titre: nomCourt(e),
        sousTitre: `${STATUTS[e.agrement].label} · ${nf(e.eleves.total)} élèves`,
        couleur: STATUTS[e.agrement].color,
        forme: formeDe(e),
        lat: e.position!.lat,
        lng: e.position!.lng,
        approx: e.position!.approx,
      })),
  );
}
