import type { PointCarte } from "@/components/Carte";
import { STATUTS } from "./config";
import { formeDe, nf, nomCourt } from "./format";
import type { Etablissement } from "./types";

export function versPoints(liste: Etablissement[]): PointCarte[] {
  return liste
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
    }));
}
