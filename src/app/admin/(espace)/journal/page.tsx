import Link from "next/link";
import { and, desc, eq, ilike, lt, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { ACTION_LABELS, Changes, fmt } from "@/components/admin/History";
import { can } from "@/lib/auth/permissions";
import { requirePage } from "@/lib/server/auth";

export const metadata = { title: "Journal" };
const PAGE = 50;

/** Audit log: admins read everything, agents only their own actions. */
export default async function Journal({ searchParams }: { searchParams: Promise<{ avant?: string; action?: string; q?: string }> }) {
  const u = await requirePage("account.self");
  const sp = await searchParams;
  const conds: SQL[] = [];
  if (!can(u, "audit.readAll")) conds.push(eq(schema.auditLog.actorId, u.id));
  if (sp.avant && /^\d+$/.test(sp.avant)) conds.push(lt(schema.auditLog.id, Number(sp.avant)));
  if (sp.action) conds.push(eq(schema.auditLog.action, sp.action));
  if (sp.q) conds.push(ilike(schema.auditLog.actorLabel, `%${sp.q.replace(/[%_]/g, "")}%`));
  const rows = await db.select().from(schema.auditLog).where(and(...conds)).orderBy(desc(schema.auditLog.id)).limit(PAGE);
  const last = rows.at(-1);
  const query = (extra: Record<string, string>) => new URLSearchParams({ ...(sp.action ? { action: sp.action } : {}), ...(sp.q ? { q: sp.q } : {}), ...extra }).toString();
  return (
    <>
      <h1>Journal des modifications</h1>
      <p className="discret">{can(u, "audit.readAll") ? "Toutes les actions, de la plus récente à la plus ancienne. Le journal ne peut être ni modifié ni effacé." : "Vos actions, de la plus récente à la plus ancienne."}</p>
      <form className="filtres-admin" method="get">
        <label>
          <span>Action</span>
          <select name="action" defaultValue={sp.action ?? ""}>
            <option value="">Toutes</option>
            {Object.entries(ACTION_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {can(u, "audit.readAll") && (
          <label>
            <span>Auteur</span>
            <input name="q" defaultValue={sp.q} placeholder="Nom ou e-mail" />
          </label>
        )}
        <div className="actions">
          <button className="bouton" type="submit">
            Filtrer
          </button>
        </div>
      </form>
      <div className="tableau-defile">
        <table className="tableau journal">
          <thead>
            <tr>
              <th>Date</th>
              <th>Auteur</th>
              <th>Action</th>
              <th>Objet</th>
              <th>Avant / après</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.at.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "medium", timeZone: "Africa/Brazzaville" })}</td>
                <td>{r.actorLabel}</td>
                <td>{ACTION_LABELS[r.action] ?? r.action}</td>
                <td>
                  {r.entity === "school" && r.entityId ? <Link href={`/admin/etablissements/${r.entityId}`}>Établissement</Link> : r.entity === "link" && r.entityId && can(u, "links.manage") ? <Link href={`/admin/liens/${r.entityId}`}>Lien</Link> : r.entity === "submission" && r.entityId ? <Link href={`/admin/a-valider/${r.entityId}`}>Contribution</Link> : r.entity}
                </td>
                <td>{Array.isArray(r.changes) ? <Changes changes={r.changes} /> : r.changes ? <small className="discret">{fmt(r.changes).slice(0, 300)}</small> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === PAGE && last && (
        <p>
          <Link href={`/admin/journal?${query({ avant: String(last.id) })}`}>Entrées plus anciennes</Link>
        </p>
      )}
    </>
  );
}
