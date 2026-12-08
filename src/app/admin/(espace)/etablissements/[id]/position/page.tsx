import Link from "next/link";
import { notFound } from "next/navigation";
import PositionEditor from "@/components/admin/PositionEditor";
import { requirePage } from "@/lib/server/auth";
import { positionHistory, schoolById } from "@/lib/server/schools";

export const metadata = { title: "Position" };

const PREC: Record<string, string> = { gps: "GPS", rue: "rue", quartier: "quartier", manual: "placement manuel" };

export default async function Position({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nouveau?: string }> }) {
  const { id } = await params;
  const e = await schoolById(id);
  if (!e) notFound();
  await requirePage("position.edit", e.departement);
  const history = await positionHistory(e.id);
  const nouveau = (await searchParams).nouveau === "1";
  return (
    <>
      <p className="fil">
        <Link href="/admin/etablissements">Établissements</Link> / <Link href={`/admin/etablissements/${e.id}`}>{e.nom}</Link> / Position
      </p>
      <h1>Position de {e.sigle ?? e.nom}</h1>
      {nouveau && <p className="info">Établissement publié. Placez-le maintenant sur la carte.</p>}
      <p>
        {e.position ? (
          <>
            Position actuelle : {e.position.approx ? <span className="etiquette etiquette--attente">Position approximative</span> : <span className="etiquette etiquette--ok">Relevé GPS</span>}{" "}
            {e.position.source && <small className="discret">Source : {e.position.source}</small>}
          </>
        ) : (
          <span className="etiquette etiquette--alerte">Pas encore placé sur la carte</span>
        )}
      </p>
      <PositionEditor id={e.id} address={e.adresse} departement={e.departement} current={e.position ? { lat: e.position.lat, lng: e.position.lng, approx: e.position.approx, precision: e.position.precision ?? null } : null} />
      <section className="panneau-admin">
        <h2>Historique des positions</h2>
        <table className="tableau tableau--compact">
          <thead>
            <tr>
              <th>Date</th>
              <th>Coordonnées</th>
              <th>Précision</th>
              <th>Source</th>
              <th>Par</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h, i) => (
              <tr key={h.id}>
                <td>
                  {h.setAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })}
                  {i === 0 && " (actuelle)"}
                </td>
                <td>
                  {h.lat.toFixed(5)}, {h.lng.toFixed(5)}
                </td>
                <td>
                  {PREC[h.precision]}
                  {h.approximate ? ", approximative" : ""}
                </td>
                <td>{h.source}</td>
                <td>{h.setBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
