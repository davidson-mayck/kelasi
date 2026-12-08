import Link from "next/link";
import { and, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { STATUTS } from "@/lib/config";
import { LINK_TYPES } from "@/lib/links";
import { requirePage } from "@/lib/server/auth";
import { adminSchools } from "@/lib/server/schools";
import { deptScope } from "@/lib/server/scope";
import type { Agrement } from "@/lib/types";

export const metadata = { title: "Tableau de bord" };

export default async function TableauDeBord() {
  const u = await requirePage();
  const schools = await adminSchools({ departements: u.role === "admin" ? null : u.departements });
  const waiting = await db
    .select({ type: schema.contributionLinks.type, status: schema.submissions.status, n: sql<number>`count(*)::int` })
    .from(schema.submissions)
    .innerJoin(schema.contributionLinks, eq(schema.contributionLinks.id, schema.submissions.linkId))
    .where(and(inArray(schema.submissions.status, ["queued", "awaiting_consensus"]), deptScope(u, schema.submissions.departement)))
    .groupBy(schema.contributionLinks.type, schema.submissions.status);
  const now = new Date();
  const expiring =
    u.role === "admin"
      ? await db
          .select()
          .from(schema.contributionLinks)
          .where(and(isNull(schema.contributionLinks.revokedAt), gt(schema.contributionLinks.expiresAt, now), lt(schema.contributionLinks.expiresAt, new Date(now.getTime() + 7 * 86_400_000))))
          .orderBy(schema.contributionLinks.expiresAt)
      : [];
  const count = (t: string, s: string) => waiting.find((w) => w.type === t && w.status === s)?.n ?? 0;
  const sansPosition = schools.filter((s) => !s.position);
  const approx = schools.filter((s) => s.position?.approx);

  return (
    <>
      <h1>Tableau de bord</h1>
      {u.role === "agent" && <p className="discret">Vos départements : {u.departements.join(", ")}.</p>}
      <section className="tuiles">
        <div className="tuile">
          <b>{schools.filter((s) => s.status === "published").length}</b>
          <span>établissements publiés</span>
          <small>{schools.filter((s) => s.status === "draft").length} brouillon(s)</small>
        </div>
        <Link className="tuile tuile--lien" href="/admin/etablissements?sans_position=1">
          <b>{sansPosition.length}</b>
          <span>sans position</span>
          <small>{approx.length} en position approximative</small>
        </Link>
        <Link className="tuile tuile--lien" href="/admin/a-valider">
          <b>{waiting.filter((w) => w.status === "queued").reduce((a, w) => a + w.n, 0)}</b>
          <span>contributions à valider</span>
          <small>{waiting.filter((w) => w.status === "awaiting_consensus").reduce((a, w) => a + w.n, 0)} en attente de consensus</small>
        </Link>
      </section>

      <div className="grille-2">
        <section className="panneau-admin">
          <h2>Établissements par statut</h2>
          <table className="tableau">
            <tbody>
              {(Object.keys(STATUTS) as Agrement[]).map((s) => (
                <tr key={s}>
                  <td>
                    <i className="puce-couleur" style={{ background: STATUTS[s].color }} /> {STATUTS[s].label}
                  </td>
                  <td className="nombre">
                    <Link href={`/admin/etablissements?statut=${s}`}>{schools.filter((e) => e.agrement === s).length}</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="panneau-admin">
          <h2>Contributions en attente, par type de lien</h2>
          <table className="tableau">
            <thead>
              <tr>
                <th>Type de lien</th>
                <th className="nombre">À valider</th>
                <th className="nombre">Attente de consensus</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(LINK_TYPES) as (keyof typeof LINK_TYPES)[]).map((t) => (
                <tr key={t}>
                  <td>{LINK_TYPES[t]}</td>
                  <td className="nombre">{count(t, "queued")}</td>
                  <td className="nombre">{count(t, "awaiting_consensus")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {u.role === "admin" && (
        <section className="panneau-admin">
          <h2>Liens qui expirent dans les 7 jours</h2>
          {expiring.length === 0 ? (
            <p className="discret">Aucun.</p>
          ) : (
            <ul className="liste-simple">
              {expiring.map((l) => (
                <li key={l.id}>
                  <Link href={`/admin/liens/${l.id}`}>{l.label}</Link> · {LINK_TYPES[l.type]} · expire le {l.expiresAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
