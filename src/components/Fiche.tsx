"use client";

import { useState } from "react";
import Performances from "./Performances";
import { ARRONDISSEMENTS_BRAZZAVILLE } from "@/lib/config";
import { nf, pct } from "@/lib/format";
import { taux } from "@/lib/stats";
import type { Etablissement } from "@/lib/types";

const ONGLETS = ["Aperçu", "Performances", "Tarifs et frais", "Cycles et séries", "Agrément"] as const;
type Onglet = (typeof ONGLETS)[number];

function Ligne({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="ligne">
      <dt>{k}</dt>
      <dd>{v ?? <span className="discret">Non communiqué</span>}</dd>
    </div>
  );
}

function Repartition({ label, total, part, partLabel, resteLabel }: { label: string; total: number | null; part: number | null | undefined; partLabel: string; resteLabel: string }) {
  const t = taux(part, total);
  return (
    <div className="repart">
      <div className="repart__tete">
        <span>{label}</span>
        <b>{nf(total)}</b>
      </div>
      {t != null ? (
        <>
          <div className="jauge" aria-hidden>
            <div style={{ width: `${t * 100}%` }} />
          </div>
          <div className="repart__legende">
            <span>
              <i className="pt pt--1" />
              {partLabel} {nf(part)} ({pct(t)})
            </span>
            <span>
              <i className="pt pt--0" />
              {resteLabel} {nf((total ?? 0) - (part ?? 0))}
            </span>
          </div>
        </>
      ) : (
        part != null && total != null && part > total && (
          <p className="avis">Données incohérentes dans la source : {nf(part)} pour {nf(total)} au total.</p>
        )
      )}
    </div>
  );
}

export default function Fiche({ e, moyennes }: { e: Etablissement; moyennes: Record<string, Record<string, number>> }) {
  const [onglet, setOnglet] = useState<Onglet>("Aperçu");
  const salles = e.infrastructures["Salles de classe"];
  const parEns = e.eleves.total != null && e.enseignants.total ? e.eleves.total / e.enseignants.total : null;
  const parSalle = e.eleves.total != null && salles ? e.eleves.total / salles : null;
  const infra = Object.entries(e.infrastructures).filter(([, v]) => v);

  return (
    <div className="fiche">
      <div className="onglets" role="tablist" aria-label="Fiche de l'établissement">
        {ONGLETS.map((o) => (
          <button
            key={o}
            role="tab"
            id={`tab-${o}`}
            aria-selected={onglet === o}
            aria-controls={`panneau-${o}`}
            className={onglet === o ? "onglet onglet--actif" : "onglet"}
            onClick={() => setOnglet(o)}
          >
            {o}
          </button>
        ))}
      </div>

      <div className="panneau" role="tabpanel" id={`panneau-${onglet}`} aria-labelledby={`tab-${onglet}`}>
        {onglet === "Aperçu" && (
          <div className="grille-2">
            <section>
              <h2>Informations administratives</h2>
              <dl>
                <Ligne k="Adresse" v={e.adresse} />
                <Ligne
                  k="Arrondissement"
                  v={e.arrondissement ? `${e.arrondissement}. ${ARRONDISSEMENTS_BRAZZAVILLE[e.arrondissement]}${e.arrondissementDeduit ? " (déduit de la position)" : ""}` : null}
                />
                <Ligne k="Ville / département" v={e.departement} />
                <Ligne k="Téléphone" v={e.telephones.length ? e.telephones.join(" / ") : null} />
                <Ligne k="E-mail" v={e.email} />
                <Ligne k="Horaires d'ouverture" v={e.horaires ?? null} />
                <Ligne k="Capacité d'accueil" v={e.capacite ? `${nf(e.capacite)} places` : null} />
                {e.conventionnement && <Ligne k="Conventionnement" v={e.conventionnement} />}
              </dl>
            </section>
            <section>
              <h2>Effectifs</h2>
              <div className="ratios">
                <div>
                  <b>{nf(e.eleves.total)}</b>
                  <span>élèves</span>
                </div>
                <div>
                  <b>{parEns?.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) ?? "n.d."}</b>
                  <span>élèves par enseignant</span>
                </div>
                <div>
                  <b>{parSalle ? Math.round(parSalle) : "n.d."}</b>
                  <span>élèves par salle</span>
                </div>
              </div>
              <Repartition label="Élèves" total={e.eleves.total} part={e.eleves.filles} partLabel="Filles" resteLabel="Garçons" />
              <Repartition label="Enseignants" total={e.enseignants.total} part={e.enseignants.femmes} partLabel="Femmes" resteLabel="Hommes" />
              <Repartition label="Personnel administratif" total={e.administratif.total} part={e.administratif.femmes} partLabel="Femmes" resteLabel="Hommes" />
            </section>
            {infra.length > 0 && (
              <section className="pleine">
                <h2>Infrastructures</h2>
                <ul className="infra">
                  {infra.map(([k, v]) => (
                    <li key={k}>
                      <b>{v}</b>
                      <span>{k}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {onglet === "Performances" && <Performances examens={e.examens} moyennes={moyennes} departement={e.departement} />}

        {onglet === "Tarifs et frais" &&
          (e.nature === "Public" ? (
            <p className="mention mention--ok">Gratuit : École Publique</p>
          ) : (
            <>
              <p className="mention">La grille tarifaire de cet établissement n&apos;a pas encore été communiquée.</p>
              <p className="discret">
                Elle détaillera en FCFA les frais d&apos;inscription et de réinscription par classe, l&apos;écolage, les frais
                d&apos;examen, la cantine et les fournitures.
              </p>
            </>
          ))}

        {onglet === "Cycles et séries" && (
          <div className="cycles">
            {e.lycee && (
              <details open>
                <summary>Lycée</summary>
                <dl>
                  <Ligne k="Niveaux" v={e.lycee.niveaux} />
                  <Ligne k="Séries / options" v={e.lycee.series.length ? e.lycee.series.join(", ") : null} />
                  <Ligne k="Diplôme préparé" v="Baccalauréat technique" />
                </dl>
              </details>
            )}
            {e.college && (
              <details open>
                <summary>Collège</summary>
                <dl>
                  <Ligne k="Niveaux" v={e.college.niveaux} />
                  <Ligne k="Filières" v={e.college.filieres} />
                  <Ligne k="Diplôme préparé" v="Brevet d'études techniques (BET)" />
                </dl>
              </details>
            )}
            {!e.lycee && !e.college && <p className="mention">Cycles non renseignés.</p>}
          </div>
        )}

        {onglet === "Agrément" && <Agrement e={e} />}
      </div>
      {e.source && <p className="source">Source : {e.source}.</p>}
    </div>
  );
}

function Agrement({ e }: { e: Etablissement }) {
  switch (e.agrement) {
    case "public":
      return <p className="mention mention--ok">École Publique</p>;
    case "agree":
      return (
        <>
          <p className="mention mention--info">Établissement privé agréé{e.agrementDetail ? ` (agrément ${e.agrementDetail.toLowerCase()})` : ""}</p>
          {e.arrete?.numero ? (
            <dl>
              <Ligne k="Arrêté n°" v={e.arrete.numero} />
              <Ligne k="Date de l'arrêté" v={e.arrete.date ? new Date(e.arrete.date).toLocaleDateString("fr-FR") : null} />
            </dl>
          ) : (
            <p className="discret">Le numéro et la date de l&apos;arrêté ministériel, ainsi que sa copie numérisée, seront ajoutés dès leur transmission.</p>
          )}
        </>
      );
    case "en_cours":
      return <p className="mention mention--attente">Agrément en cours</p>;
    case "non_agree":
      return <p className="mention mention--alerte">École Non Agréée</p>;
    default:
      return <p className="mention">Statut d&apos;agrément non renseigné dans la source.</p>;
  }
}
