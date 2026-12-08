"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import CarteClient from "./CarteClient";
import Legende, { BadgeStatut, Pastille } from "./Legende";
import AvisPositions from "./AvisPositions";
import { ARRONDISSEMENTS_BRAZZAVILLE, CENTRE_BRAZZAVILLE, CENTRE_CONGO, NIVEAU_LIBELLES, STATUTS } from "@/lib/config";
import { formeDe, nf } from "@/lib/format";
import { versPoints } from "@/lib/points";
import { correspond, taux } from "@/lib/stats";
import type { Agrement, Etablissement, Niveau } from "@/lib/types";

type Vue = "liste" | "carte";
type Tri = "az" | "za";

function bascule<T>(liste: T[], v: T): T[] {
  return liste.includes(v) ? liste.filter((x) => x !== v) : [...liste, v];
}

export default function Explorateur({ etablissements, departement }: { etablissements: Etablissement[]; departement: string }) {
  const params = useSearchParams();
  const [vue, setVue] = useState<Vue>(params.get("vue") === "carte" ? "carte" : "liste");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [tri, setTri] = useState<Tri>("az");
  const [statuts, setStatuts] = useState<Agrement[]>([]);
  const [niveaux, setNiveaux] = useState<Niveau[]>([]);
  const [serie, setSerie] = useState("");
  const [arr, setArr] = useState<string>("");

  const statutsPresents = useMemo(
    () => (Object.keys(STATUTS) as Agrement[]).filter((s) => etablissements.some((e) => e.agrement === s)),
    [etablissements],
  );
  const niveauxPresents = useMemo(
    () => (Object.keys(NIVEAU_LIBELLES) as Niveau[]).filter((n) => etablissements.some((e) => e.niveaux.includes(n))),
    [etablissements],
  );
  const series = useMemo(
    () => [...new Set(etablissements.flatMap((e) => e.lycee?.series ?? []))].sort((a, b) => a.localeCompare(b, "fr")),
    [etablissements],
  );
  const arrondissements = useMemo(
    () => [...new Set(etablissements.map((e) => e.arrondissement).filter((x): x is number => x != null))].sort((a, b) => a - b),
    [etablissements],
  );

  const resultat = useMemo(() => {
    const liste = etablissements.filter(
      (e) =>
        correspond(e, q) &&
        (statuts.length === 0 || statuts.includes(e.agrement)) &&
        (niveaux.length === 0 || niveaux.some((n) => e.niveaux.includes(n))) &&
        (!serie || (e.lycee?.series ?? []).includes(serie)) &&
        (!arr || String(e.arrondissement) === arr),
    );
    const sens = tri === "az" ? 1 : -1;
    return liste.sort((a, b) => sens * a.nom.localeCompare(b.nom, "fr", { sensitivity: "base" }));
  }, [etablissements, q, statuts, niveaux, serie, arr, tri]);

  const points = useMemo(() => versPoints(resultat), [resultat]);
  const filtresActifs = statuts.length + niveaux.length + (serie ? 1 : 0) + (arr ? 1 : 0) + (q ? 1 : 0);

  return (
    <div className="explorateur">
      <div className="barre">
        <div className="bascule" role="tablist" aria-label="Mode d'affichage">
          <button role="tab" aria-selected={vue === "liste"} className={vue === "liste" ? "actif" : ""} onClick={() => setVue("liste")}>
            Vue liste
          </button>
          <button role="tab" aria-selected={vue === "carte"} className={vue === "carte" ? "actif" : ""} onClick={() => setVue("carte")}>
            Vue carte
          </button>
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Rechercher (nom, adresse, série)…"
          aria-label="Rechercher un établissement"
          className="barre__recherche"
        />
        <label className="barre__tri">
          <span>Trier</span>
          <select value={tri} onChange={(e) => setTri(e.target.value as Tri)}>
            <option value="az">Nom (A à Z)</option>
            <option value="za">Nom (Z à A)</option>
          </select>
        </label>
      </div>

      <details className="filtres">
        <summary>
          Filtres{filtresActifs ? ` (${filtresActifs})` : ""}
          {filtresActifs > 0 && (
            <button
              type="button"
              className="lien"
              onClick={(ev) => {
                ev.preventDefault();
                setStatuts([]);
                setNiveaux([]);
                setSerie("");
                setArr("");
                setQ("");
              }}
            >
              Tout effacer
            </button>
          )}
        </summary>
        <fieldset>
          <legend>Statut</legend>
          {statutsPresents.map((s) => (
            <label key={s} className={statuts.includes(s) ? "puce puce--active" : "puce"}>
              <input type="checkbox" checked={statuts.includes(s)} onChange={() => setStatuts(bascule(statuts, s))} />
              <Pastille couleur={STATUTS[s].color} taille={10} />
              {STATUTS[s].label}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Type d&apos;enseignement</legend>
          {niveauxPresents.map((n) => (
            <label key={n} className={niveaux.includes(n) ? "puce puce--active" : "puce"}>
              <input type="checkbox" checked={niveaux.includes(n)} onChange={() => setNiveaux(bascule(niveaux, n))} />
              {NIVEAU_LIBELLES[n]}
            </label>
          ))}
        </fieldset>
        <div className="filtres__ligne">
          {series.length > 0 && (
            <label>
              <span>Série (lycée)</span>
              <select value={serie} onChange={(e) => setSerie(e.target.value)}>
                <option value="">Toutes</option>
                {series.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
          )}
          {departement === "Brazzaville" && arrondissements.length > 0 && (
            <label>
              <span>Arrondissement</span>
              <select value={arr} onChange={(e) => setArr(e.target.value)}>
                <option value="">Tous</option>
                {arrondissements.map((a) => (
                  <option key={a} value={a}>
                    {a}. {ARRONDISSEMENTS_BRAZZAVILLE[a]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </details>

      <p className="compte" aria-live="polite">
        {resultat.length} établissement{resultat.length > 1 ? "s" : ""}
      </p>

      {vue === "carte" ? (
        <>
          <AvisPositions placees={points.length} total={resultat.length} />
          <CarteClient
            points={points}
            centre={departement === "Brazzaville" ? CENTRE_BRAZZAVILLE : CENTRE_CONGO}
            zoom={departement === "Brazzaville" ? 12 : 6}
            hauteur={560}
          />
          <Legende statuts={statutsPresents} />
        </>
      ) : resultat.length === 0 ? (
        <p className="vide">Aucun établissement ne correspond à ces critères.</p>
      ) : (
        <ul className="cartes-ecoles">
          {resultat.map((e) => (
            <li key={e.slug}>
              <Link href={`/etablissement/${e.slug}`} className="carte-ecole">
                <span className="carte-ecole__forme">
                  <Pastille couleur={STATUTS[e.agrement].color} forme={formeDe(e)} taille={18} />
                </span>
                <span className="carte-ecole__corps">
                  <span className="carte-ecole__nom">{e.nom}</span>
                  <span className="carte-ecole__adresse">{e.adresse ?? "Adresse non renseignée"}</span>
                  <span className="carte-ecole__meta">
                    <BadgeStatut agrement={e.agrement} />
                    <span>{e.niveaux.join(" · ")}</span>
                    <span>{nf(e.eleves.total)} élèves</span>
                    {taux(e.eleves.filles, e.eleves.total) != null && (
                      <span>{Math.round(taux(e.eleves.filles, e.eleves.total)! * 100)} % de filles</span>
                    )}
                    {e.lycee?.series.length ? <span>Séries {e.lycee.series.join(", ")}</span> : null}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
