import Link from "next/link";
import { applyFilter, filterToQuery, readFilter } from "@/lib/admin-filters";
import { ARRONDISSEMENTS_BRAZZAVILLE, DEPARTEMENTS, NIVEAUX, NIVEAU_LIBELLES, STATUTS } from "@/lib/config";
import { can } from "@/lib/auth/permissions";
import { requirePage } from "@/lib/server/auth";
import { adminSchools } from "@/lib/server/schools";
import type { Agrement } from "@/lib/types";

export const metadata = { title: "Établissements" };

const ETATS = { published: "Publié", draft: "Brouillon", archived: "Archivé" } as const;

export default async function Liste({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const u = await requirePage();
  const f = readFilter(await searchParams);
  const all = await adminSchools({ departements: u.role === "admin" ? null : u.departements, includeArchived: f.etat === "archived" });
  const list = applyFilter(all, f);
  const series = [...new Set(all.flatMap((e) => e.lycee?.series ?? []))].sort((a, b) => a.localeCompare(b, "fr"));
  const departements = u.role === "admin" ? DEPARTEMENTS : u.departements;
  const qs = filterToQuery(f);

  return (
    <>
      <div className="titre-actions">
        <h1>Établissements</h1>
        <div className="actions">
          {can(u, "school.create") && (
            <Link className="bouton" href="/admin/etablissements/nouveau">
              Ajouter
            </Link>
          )}
          <a className="bouton bouton--secondaire" href={`/api/admin/export?format=xlsx&${qs}`}>
            Exporter (Excel)
          </a>
          <a className="bouton bouton--secondaire" href={`/api/admin/export?format=csv&${qs}`}>
            Exporter (CSV)
          </a>
        </div>
      </div>

      <form className="filtres-admin" method="get">
        <label>
          <span>Recherche</span>
          <input type="search" name="q" defaultValue={f.q} placeholder="Nom, adresse, série…" />
        </label>
        <label>
          <span>Département</span>
          <select name="departement" defaultValue={f.departement ?? ""}>
            <option value="">Tous</option>
            {departements.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Arrondissement</span>
          <select name="arr" defaultValue={f.arr ?? ""}>
            <option value="">Tous</option>
            {Object.entries(ARRONDISSEMENTS_BRAZZAVILLE).map(([n, a]) => (
              <option key={n} value={n}>
                {n}. {a}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Série</span>
          <select name="serie" defaultValue={f.serie ?? ""}>
            <option value="">Toutes</option>
            {series.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span>État</span>
          <select name="etat" defaultValue={f.etat ?? ""}>
            <option value="">Publiés et brouillons</option>
            {Object.entries(ETATS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <fieldset>
          <legend>Statut</legend>
          {(Object.keys(STATUTS) as Agrement[]).map((s) => (
            <label key={s} className="puce">
              <input type="checkbox" name="statut" value={s} defaultChecked={f.statut?.includes(s)} /> {STATUTS[s].label}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Type d&apos;enseignement</legend>
          {NIVEAUX.map((n) => (
            <label key={n} className="puce">
              <input type="checkbox" name="niveau" value={n} defaultChecked={f.niveau?.includes(n)} /> {NIVEAU_LIBELLES[n]}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Position</legend>
          <label className="puce">
            <input type="checkbox" name="sans_position" value="1" defaultChecked={f.sansPosition} /> Sans position
          </label>
          <label className="puce">
            <input type="checkbox" name="approx" value="1" defaultChecked={f.approx} /> Position approximative
          </label>
        </fieldset>
        <div className="actions">
          <button className="bouton" type="submit">
            Filtrer
          </button>
          <Link className="lien" href="/admin/etablissements">
            Tout effacer
          </Link>
        </div>
      </form>

      <p className="compte">
        {list.length} établissement{list.length > 1 ? "s" : ""}
      </p>
      <div className="tableau-defile">
        <table className="tableau">
          <thead>
            <tr>
              <th>Nom</th>
              <th>Département</th>
              <th>Statut</th>
              <th>Position</th>
              <th>État</th>
              <th>Modifié le</th>
            </tr>
          </thead>
          <tbody>
            {list.map((e) => (
              <tr key={e.id}>
                <td>
                  <Link href={`/admin/etablissements/${e.id}`}>{e.nom}</Link>
                  <br />
                  <small className="discret">{e.adresse ?? "Adresse non renseignée"}</small>
                </td>
                <td>
                  {e.departement}
                  {e.arrondissement ? ` · arr. ${e.arrondissement}` : ""}
                </td>
                <td>
                  <i className="puce-couleur" style={{ background: STATUTS[e.agrement].color }} /> {STATUTS[e.agrement].label}
                </td>
                <td>
                  <Link href={`/admin/etablissements/${e.id}/position`}>
                    {!e.position ? <span className="etiquette etiquette--alerte">Sans position</span> : e.position.approx ? <span className="etiquette etiquette--attente">Approximative</span> : <span className="etiquette etiquette--ok">GPS</span>}
                  </Link>
                </td>
                <td>{ETATS[e.status]}</td>
                <td>{e.updatedAt.toLocaleDateString("fr-FR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
