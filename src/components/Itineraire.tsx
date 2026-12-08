"use client";

import { useState } from "react";
import { distanceMetres, formatDistance } from "@/lib/stats";
import type { Position } from "@/lib/types";

/**
 * Ouvre Google Maps avec l'établissement pour destination ; Google Maps utilise la
 * position de l'usager comme point de départ. Si l'usager l'autorise, la distance
 * à vol d'oiseau est affichée avant l'ouverture.
 */
export default function Itineraire({ position, adresse }: { position: Position | null; adresse: string }) {
  const [distance, setDistance] = useState<string | null>(null);
  const destination = position ? `${position.lat},${position.lng}` : adresse;
  const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;

  function estimer() {
    if (!position || !("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setDistance(formatDistance(distanceMetres([p.coords.latitude, p.coords.longitude], [position.lat, position.lng]))),
      () => setDistance(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 },
    );
  }

  return (
    <span className="itineraire">
      <a className="bouton" href={url} target="_blank" rel="noopener noreferrer">
        Itinéraire
      </a>
      {position && !distance && (
        <button type="button" className="lien" onClick={estimer}>
          À quelle distance suis-je ?
        </button>
      )}
      {distance && <span className="itineraire__distance">À environ {distance} à vol d&apos;oiseau</span>}
    </span>
  );
}
