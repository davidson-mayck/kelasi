"use client";

import { useState } from "react";
import { nf, pct } from "@/lib/format";
import { taux, tauxExamen } from "@/lib/stats";
import type { ExamenAnnee } from "@/lib/types";

const LIBELLES: Record<string, string> = {
  "BAC Technique": "Baccalauréat technique",
  BET: "Brevet d'études techniques (BET)",
};

export default function Performances({
  examens,
  moyennes,
  departement,
}: {
  examens: Record<string, ExamenAnnee[]>;
  moyennes: Record<string, Record<string, number>>;
  departement: string;
}) {
  const disponibles = Object.keys(examens).filter((k) => examens[k].some((l) => l.inscrits));
  const [examen, setExamen] = useState(disponibles[0] ?? "");
  const [tableau, setTableau] = useState(false);

  if (!disponibles.length)
    return <p className="mention">Aucun résultat aux examens d&apos;État n&apos;est encore publié pour cet établissement.</p>;

  const lignes = examens[examen];
  const moy = moyennes[examen] ?? {};

  return (
    <div className="perf">
      <div className="perf__barre">
        <label>
          <span>Examen</span>
          <select value={examen} onChange={(e) => setExamen(e.target.value)}>
            {disponibles.map((k) => (
              <option key={k} value={k}>
                {LIBELLES[k] ?? k}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className="lien" onClick={() => setTableau(!tableau)}>
          {tableau ? "Voir le graphique" : "Voir le tableau"}
        </button>
      </div>

      {tableau ? (
        <table className="donnees">
          <thead>
            <tr>
              <th>Session</th>
              <th>Inscrits</th>
              <th>Admis</th>
              <th>Taux de réussite</th>
              <th>Taux des filles</th>
              <th>Moyenne {departement}</th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l) => (
              <tr key={l.annee}>
                <td>{l.annee}</td>
                <td>{nf(l.inscrits)}</td>
                <td>{nf(l.admis)}</td>
                <td>{pct(tauxExamen(l))}</td>
                <td>{pct(taux(l.admisesF, l.inscritesF))}</td>
                <td>{pct(moy[l.annee])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <Histogramme lignes={lignes} moyennes={moy} departement={departement} />
      )}
      <p className="discret">
        Taux de réussite = admis ÷ inscrits. La moyenne départementale porte sur les établissements publiés sur KELASI. Historique
        disponible : {lignes.filter((l) => l.inscrits).length} sessions.
      </p>
    </div>
  );
}

function Histogramme({ lignes, moyennes, departement }: { lignes: ExamenAnnee[]; moyennes: Record<string, number>; departement: string }) {
  const W = 640;
  const H = 260;
  const g = 44;
  const d = 16;
  const haut = 28;
  const bas = 40;
  const plotH = H - haut - bas;
  const pas = (W - g - d) / lignes.length;
  const y = (v: number) => haut + plotH * (1 - v);
  const points = lignes
    .map((l, i) => (moyennes[l.annee] != null ? `${g + pas * i + pas / 2},${y(moyennes[l.annee])}` : null))
    .filter(Boolean)
    .join(" ");

  return (
    <figure className="histo">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Taux de réussite par session">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <line x1={g} x2={W - d} y1={y(t)} y2={y(t)} className="histo__grille" />
            <text x={g - 8} y={y(t) + 4} textAnchor="end" className="histo__axe">
              {t * 100} %
            </text>
          </g>
        ))}
        {lignes.map((l, i) => {
          const t = tauxExamen(l);
          const x = g + pas * i + pas * 0.22;
          const w = pas * 0.56;
          return (
            <g key={l.annee}>
              {t != null ? (
                <>
                  <rect x={x} y={y(t)} width={w} height={plotH * t} rx="3" className="histo__barre">
                    <title>
                      {l.annee} : {pct(t)} ({nf(l.admis)} admis sur {nf(l.inscrits)})
                    </title>
                  </rect>
                  <text x={x + w / 2} y={y(t) - 6} textAnchor="middle" className="histo__valeur">
                    {Math.round(t * 100)} %
                  </text>
                </>
              ) : (
                <text x={x + w / 2} y={y(0) - 6} textAnchor="middle" className="histo__axe">
                  n.d.
                </text>
              )}
              <text x={g + pas * i + pas / 2} y={H - bas + 18} textAnchor="middle" className="histo__axe">
                {l.annee}
              </text>
            </g>
          );
        })}
        {points && (
          <>
            <polyline points={points} className="histo__moyenne" />
            {lignes.map((l, i) =>
              moyennes[l.annee] != null ? <circle key={l.annee} cx={g + pas * i + pas / 2} cy={y(moyennes[l.annee])} r="3.5" className="histo__point" /> : null,
            )}
          </>
        )}
      </svg>
      <figcaption className="histo__legende">
        <span>
          <i className="pt pt--1" /> Taux de réussite de l&apos;établissement
        </span>
        <span>
          <i className="pt pt--ligne" /> Moyenne {departement}
        </span>
      </figcaption>
    </figure>
  );
}
