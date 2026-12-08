"use client";

import L from "leaflet";
import Link from "next/link";
import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { Forme } from "@/lib/config";

export interface PointCarte {
  slug: string;
  titre: string;
  sousTitre: string;
  couleur: string;
  forme: Forme;
  lat: number;
  lng: number;
  approx: boolean;
}

function svgForme(forme: Forme, couleur: string, approx: boolean): string {
  const trait = approx ? 'stroke-dasharray="3 2"' : "";
  const commun = `fill="${couleur}" stroke="#fff" stroke-width="2.5" ${trait}`;
  const corps =
    forme === "carre"
      ? `<rect x="4" y="4" width="20" height="20" rx="3" ${commun}/>`
      : forme === "triangle"
        ? `<path d="M14 3 L25 24 L3 24 Z" ${commun} stroke-linejoin="round"/>`
        : `<circle cx="14" cy="14" r="10.5" ${commun}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" style="filter:drop-shadow(0 1px 2px rgba(0,0,0,.45))">${corps}</svg>`;
}

const cache = new Map<string, L.DivIcon>();
function icone(p: PointCarte): L.DivIcon {
  const cle = `${p.forme}|${p.couleur}|${p.approx}`;
  let i = cache.get(cle);
  if (!i) {
    i = L.divIcon({ html: svgForme(p.forme, p.couleur, p.approx), className: "marqueur", iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -12] });
    cache.set(cle, i);
  }
  return i;
}

function Cadrage({ points, centre, zoom }: { points: PointCarte[]; centre: [number, number]; zoom: number }) {
  const carte = useMap();
  const cle = points.map((p) => p.slug).join(",");
  useEffect(() => {
    if (points.length > 1) carte.fitBounds(points.map((p) => [p.lat, p.lng] as [number, number]), { padding: [40, 40], maxZoom: 15 });
    else if (points.length === 1) carte.setView([points[0].lat, points[0].lng], 15);
    else carte.setView(centre, zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle]);
  return null;
}

export default function Carte({
  points,
  centre,
  zoom = 12,
  hauteur = 460,
}: {
  points: PointCarte[];
  centre: [number, number];
  zoom?: number;
  hauteur?: number;
}) {
  return (
    <MapContainer center={centre} zoom={zoom} style={{ height: hauteur }} className="carte" scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Cadrage points={points} centre={centre} zoom={zoom} />
      {points.map((p) => (
        <Marker key={p.slug} position={[p.lat, p.lng]} icon={icone(p)} title={p.titre}>
          <Popup>
            <strong>{p.titre}</strong>
            <br />
            {p.sousTitre}
            {p.approx && (
              <>
                <br />
                <em>Position approximative</em>
              </>
            )}
            <br />
            <Link href={`/etablissement/${p.slug}`}>Voir la fiche</Link>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
