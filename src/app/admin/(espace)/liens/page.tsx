import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { LINK_STATE_LABELS, LINK_TYPES, linkState } from "@/lib/links";
import { requirePage } from "@/lib/server/auth";

export const metadata = { title: "Liens de contribution" };

export default async function Liens() {
  await requirePage("links.manage");
  const links = await db
    .select({ l: schema.contributionLinks, n: sql<number>`(select count(*)::int from submissions s where s.link_id = ${schema.contributionLinks.id})`, school: schema.schools.name })
    .from(schema.contributionLinks)
    .leftJoin(schema.schools, eq(schema.schools.id, schema.contributionLinks.schoolId))
    .orderBy(desc(schema.contributionLinks.createdAt));
  return (
    <>
      <div className="titre-actions">
        <h1>Liens de contribution</h1>
        <Link className="bouton" href="/admin/liens/nouveau">
          Nouveau lien
        </Link>
      </div>
      <div className="tableau-defile">
        <table className="tableau">
          <thead>
            <tr>
              <th>Libellé</th>
              <th>Type</th>
              <th>Départements</th>
              <th>Expire le</th>
              <th>État</th>
              <th className="nombre">Contributions</th>
            </tr>
          </thead>
          <tbody>
            {links.map(({ l, n, school }) => {
              const st = linkState(l, n);
              return (
                <tr key={l.id}>
                  <td>
                    <Link href={`/admin/liens/${l.id}`}>{l.label}</Link>
                    {l.type === "representative" && <small className="discret"> · {school ?? "Nouvel établissement"}</small>}
                  </td>
                  <td>{LINK_TYPES[l.type]}</td>
                  <td>{l.departements.length ? l.departements.join(", ") : "Tous"}</td>
                  <td>{l.expiresAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })}</td>
                  <td>
                    <span className={`etiquette etiquette--${st === "active" ? "ok" : "alerte"}`}>{LINK_STATE_LABELS[st]}</span>
                  </td>
                  <td className="nombre">
                    {n}
                    {l.maxSubmissions ? ` / ${l.maxSubmissions}` : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
