import Link from "next/link";
import { and, asc, eq, inArray, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { LINK_TYPES } from "@/lib/links";
import { requirePage } from "@/lib/server/auth";
import { deptScope } from "@/lib/server/scope";

export const metadata = { title: "À valider" };

export default async function AValider({ searchParams }: { searchParams: Promise<{ lien?: string }> }) {
  const u = await requirePage("submission.decide");
  const sp = await searchParams;
  const conds: (SQL | undefined)[] = [deptScope(u, schema.submissions.departement)];
  if (sp.lien && /^[0-9a-f-]{36}$/.test(sp.lien)) conds.push(eq(schema.submissions.linkId, sp.lien));
  const rows = await db
    .select({ s: schema.submissions, link: schema.contributionLinks, school: schema.schools.name })
    .from(schema.submissions)
    .innerJoin(schema.contributionLinks, eq(schema.contributionLinks.id, schema.submissions.linkId))
    .leftJoin(schema.schools, eq(schema.schools.id, schema.submissions.schoolId))
    .where(and(inArray(schema.submissions.status, ["queued", "awaiting_consensus"]), ...conds))
    .orderBy(asc(schema.submissions.createdAt));
  const queued = rows.filter((r) => r.s.status === "queued");
  const waiting = rows.filter((r) => r.s.status === "awaiting_consensus");
  const name = (r: (typeof rows)[number]) => r.school ?? `${(r.s.payload as { name?: string }).name ?? "Sans nom"} (école absente de la carte)`;
  const Table = ({ list }: { list: typeof rows }) => (
    <div className="tableau-defile">
      <table className="tableau">
        <thead>
          <tr>
            <th>Établissement</th>
            <th>Département</th>
            <th>Lien</th>
            <th>Reçue le</th>
            <th>Type</th>
          </tr>
        </thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.s.id}>
              <td>
                <Link href={`/admin/a-valider/${r.s.id}`}>{name(r)}</Link>
              </td>
              <td>{r.s.departement}</td>
              <td>
                {LINK_TYPES[r.link.type]} · {r.link.label}
              </td>
              <td>{r.s.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })}</td>
              <td>{(r.s.decision as { kind?: string } | null)?.kind === "consensus" ? `Consensus (${((r.s.decision as { memberIds: string[] }).memberIds ?? []).length})` : "Contribution"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      <h1>À valider</h1>
      {u.role === "agent" && <p className="discret">Contributions de vos départements : {u.departements.join(", ")}.</p>}
      <section>
        <h2>File de validation ({queued.length})</h2>
        {queued.length ? <Table list={queued} /> : <p className="discret">Rien à valider pour l&apos;instant.</p>}
      </section>
      <section>
        <h2>En attente de consensus ({waiting.length})</h2>
        <p className="discret">Ces contributions publiques n&apos;ont pas encore assez de confirmations. Personne n&apos;est prévenu, mais vous pouvez les valider à la main.</p>
        {waiting.length ? <Table list={waiting} /> : <p className="discret">Aucune.</p>}
      </section>
    </>
  );
}
