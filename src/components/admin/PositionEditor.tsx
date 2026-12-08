"use client";

import { useState } from "react";
import MapPickerClient from "@/components/MapPickerClient";
import type { LatLng } from "@/components/MapPicker";
import { CENTRE_BRAZZAVILLE, CENTRE_CONGO } from "@/lib/config";
import { api } from "./api";

type Precision = "gps" | "rue" | "quartier" | "manual";
const PRECISIONS: Record<Precision, string> = {
  gps: "Relevé GPS sur place (position exacte)",
  rue: "Sur la bonne rue (approximative)",
  quartier: "Centre du quartier (approximative)",
  manual: "Placée à la main sur la carte (approximative)",
};
type Candidate = { label: string; lat: number; lng: number; precision: "rue" | "quartier" };

export default function PositionEditor({
  id,
  address,
  departement,
  current,
}: {
  id: string;
  address: string | null;
  departement: string;
  current: { lat: number; lng: number; approx: boolean; precision: string | null } | null;
}) {
  const [point, setPoint] = useState<LatLng | null>(current ? { lat: current.lat, lng: current.lng } : null);
  const [precision, setPrecision] = useState<Precision>((current?.precision as Precision) ?? "manual");
  const [q, setQ] = useState([address, departement === "Brazzaville" ? "Brazzaville" : departement].filter(Boolean).join(", "));
  const [candidats, setCandidats] = useState<Candidate[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [gpsEnCours, setGpsEnCours] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  function deplacer(p: LatLng, prec: Precision) {
    setPoint(p);
    setPrecision(prec);
    setMessage(null);
  }

  function gps() {
    setErreur(null);
    if (!("geolocation" in navigator)) return setErreur("Cet appareil ne fournit pas de position GPS.");
    setGpsEnCours(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGpsEnCours(false);
        deplacer({ lat: p.coords.latitude, lng: p.coords.longitude }, "gps");
        setMessage(`Position GPS relevée (précision ± ${Math.round(p.coords.accuracy)} m). Vérifiez-la puis enregistrez.`);
      },
      (e) => {
        setGpsEnCours(false);
        setErreur(e.code === 1 ? "Autorisez l'accès à la position dans le navigateur." : "Position GPS indisponible. Réessayez à l'extérieur.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  async function chercher(ev: React.FormEvent) {
    ev.preventDefault();
    setErreur(null);
    setCandidats(null);
    try {
      const r = await api<{ results: Candidate[] }>(`/api/admin/geocode?q=${encodeURIComponent(q)}`, undefined, "GET");
      setCandidats(r.results);
    } catch (e) {
      setErreur((e as Error).message);
    }
  }

  async function enregistrer() {
    if (!point) return setErreur("Placez d'abord le marqueur.");
    setEnvoi(true);
    setErreur(null);
    try {
      await api(`/api/admin/schools/${id}/position`, { lat: point.lat, lng: point.lng, precision });
      window.location.reload();
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="position">
      <div className="position__outils">
        <p>
          <b>Adresse enregistrée :</b> {address ?? "non renseignée"}
        </p>
        <button type="button" className="bouton" onClick={gps} disabled={gpsEnCours}>
          {gpsEnCours ? "Relevé en cours…" : "Utiliser ma position GPS"}
        </button>
        <form onSubmit={chercher} className="ligne-ajout">
          <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Adresse à chercher" />
          <button type="submit" className="bouton bouton--secondaire">
            Chercher l&apos;adresse sur OpenStreetMap
          </button>
        </form>
        {candidats && (
          <ul className="candidats">
            {candidats.length === 0 && <li className="discret">Aucun résultat. Cliquez sur la carte pour placer le marqueur.</li>}
            {candidats.map((c, i) => (
              <li key={i}>
                <button type="button" className="lien" onClick={() => deplacer({ lat: c.lat, lng: c.lng }, c.precision)}>
                  {c.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="champ">
          <span>Précision</span>
          <select value={precision} onChange={(e) => setPrecision(e.target.value as Precision)}>
            {(Object.keys(PRECISIONS) as Precision[]).map((p) => (
              <option key={p} value={p}>
                {PRECISIONS[p]}
              </option>
            ))}
          </select>
        </label>
        {point && (
          <p className="discret">
            {point.lat.toFixed(6)}, {point.lng.toFixed(6)} · {precision === "gps" ? "le drapeau « Position approximative » sera retiré" : "restera marquée « Position approximative »"}
          </p>
        )}
        {message && <p className="info">{message}</p>}
        {erreur && (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        )}
        <button type="button" className="bouton" onClick={enregistrer} disabled={envoi || !point}>
          Enregistrer la position
        </button>
        <p className="discret">Cliquez sur la carte ou faites glisser le marqueur. Les coordonnées de Google Maps ne sont jamais utilisées.</p>
      </div>
      <MapPickerClient value={point} onChange={(p) => deplacer(p, precision === "gps" ? "manual" : precision)} centre={departement === "Brazzaville" ? CENTRE_BRAZZAVILLE : CENTRE_CONGO} hauteur={480} />
    </div>
  );
}
