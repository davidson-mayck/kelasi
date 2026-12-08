import Link from "next/link";
import CarteClient from "@/components/CarteClient";
import Legende from "@/components/Legende";
import AvisPositions from "@/components/AvisPositions";
import { CENTRE_BRAZZAVILLE, DEPARTEMENTS, STATUTS } from "@/lib/config";
import { departementSlug, etablissements, nf, pct } from "@/lib/data";
import { versPoints } from "@/lib/points";
import { indicateurs } from "@/lib/stats";
import type { Agrement } from "@/lib/types";

/** Static, refreshed on every publication (revalidatePath) and at most every 5 minutes as a safety net. */
export const revalidate = 300;

export default async function Accueil() {
  const ETABLISSEMENTS = await etablissements();
  const k = indicateurs(ETABLISSEMENTS);
  const points = versPoints(ETABLISSEMENTS);
  const parStatut = (Object.keys(STATUTS) as Agrement[])
    .map((s) => ({ s, n: ETABLISSEMENTS.filter((e) => e.agrement === s).length }))
    .filter((x) => x.n > 0);
  const total = ETABLISSEMENTS.length;

  return (
    <>
      <section className="accroche">
        <div className="conteneur">
          <h1>Trouver un établissement scolaire au Congo</h1>
          <p>Situez une école sur la carte, vérifiez son statut et consultez ses effectifs et ses résultats aux examens d&apos;État.</p>
          <form action="/etablissements/brazzaville" className="recherche-rapide" role="search">
            <label htmlFor="q" className="sr">
              Rechercher un établissement
            </label>
            <input id="q" name="q" type="search" placeholder="Nom, quartier, série (ex. G2, F3)…" />
            <button type="submit">Rechercher</button>
          </form>
        </div>
      </section>

      <section className="conteneur section">
        <h2 className="titre-section">L&apos;essentiel</h2>
        <div className="kpis">
          <div className="kpi">
            <b>{nf(k.etablissements)}</b>
            <span>établissements publiés</span>
          </div>
          <div className="kpi">
            <b>{nf(k.eleves)}</b>
            <span>élèves</span>
            <small>sur {k.elevesCouverture} établissements renseignés</small>
          </div>
          <div className="kpi">
            <b>{pct(k.partFilles)}</b>
            <span>de filles</span>
            <small>sur {k.fillesCouverture} établissements renseignés</small>
          </div>
          <div className="kpi">
            <b>{k.elevesParEnseignant?.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) ?? "n.d."}</b>
            <span>élèves par enseignant</span>
            <small>sur {k.ratioCouverture} établissements renseignés</small>
          </div>
          {k.admissionCouverture >= 5 && (
            <div className="kpi">
              <b>{pct(k.tauxAdmission)}</b>
              <span>d&apos;admis aux examens {k.anneeAdmission}</span>
              <small>sur {k.admissionCouverture} établissements renseignés</small>
            </div>
          )}
        </div>
        <div className="repartition" aria-label="Répartition par statut">
          {parStatut.map(({ s, n }) => (
            <span key={s} style={{ flexGrow: n, background: STATUTS[s].color }} title={`${STATUTS[s].label} : ${n}`} />
          ))}
        </div>
        <ul className="repartition__legende">
          {parStatut.map(({ s, n }) => (
            <li key={s}>
              <i style={{ background: STATUTS[s].color }} />
              {STATUTS[s].label} : <b>{n}</b> ({Math.round((n / total) * 100)} %)
            </li>
          ))}
        </ul>
      </section>

      <section className="conteneur section">
        <h2 className="titre-section">La carte</h2>
        <AvisPositions placees={points.length} total={total} />
        <CarteClient points={points} centre={CENTRE_BRAZZAVILLE} zoom={12} hauteur={480} />
        <Legende />
      </section>

      <section className="conteneur section">
        <h2 className="titre-section">Recherche par département</h2>
        <div className="departements">
          {DEPARTEMENTS.map((d) => {
            const n = ETABLISSEMENTS.filter((e) => e.departement === d).length;
            return (
              <Link key={d} href={`/etablissements/${departementSlug(d)}`} className={n ? "departement" : "departement departement--vide"}>
                <span>{d}</span>
                <small>{n ? `${n} établissement${n > 1 ? "s" : ""}` : "Données à venir"}</small>
              </Link>
            );
          })}
        </div>
      </section>
    </>
  );
}
