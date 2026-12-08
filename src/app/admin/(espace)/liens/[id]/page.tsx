import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import LinkActions from "@/components/admin/LinkActions";
import { FIELD_LABELS } from "@/lib/consensus";
import { LINK_STATE_LABELS, LINK_TYPES, linkState, MODES, ON_CONSENSUS, ruleSchema, VALIDATORS } from "@/lib/links";
import { requirePage } from "@/lib/server/auth";
import { appUrl } from "@/lib/server/mail";

export const metadata = { title: "Lien de contribution" };

export default async function LienDetail({ params }: { params: Promise<{ id: string }> }) {
  await requirePage("links.manage");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [link] = await db.select().from(schema.contributionLinks).where(eq(schema.contributionLinks.id, id)).limit(1);
  if (!link) notFound();
  const [rules, stats, school] = await Promise.all([
    db.select().from(schema.linkRules).where(eq(schema.linkRules.linkId, id)).orderBy(desc(schema.linkRules.version)),
    db.select({ status: schema.submissions.status, n: sql<number>`count(*)::int` }).from(schema.submissions).where(eq(schema.submissions.linkId, id)).groupBy(schema.submissions.status),
    link.schoolId ? db.select({ name: schema.schools.name }).from(schema.schools).where(eq(schema.schools.id, link.schoolId)).limit(1) : Promise.resolve([]),
  ]);
  const total = stats.reduce((a, s) => a + s.n, 0);
  const st = linkState(link, total);
  const url = appUrl(`/contribuer/${link.token}`);
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
  const current = rules[0];
  const S: Record<string, string> = { awaiting_consensus: "En attente de consensus", queued: "À valider", grouped: "Regroupées (consensus)", validated: "Validées", rejected: "Rejetées" };

  return (
    <>
      <p className="fil">
        <Link href="/admin/liens">Liens de contribution</Link> / {link.label}
      </p>
      <h1>{link.label}</h1>
      <p>
        {LINK_TYPES[link.type]} · <span className={`etiquette etiquette--${st === "active" ? "ok" : "alerte"}`}>{LINK_STATE_LABELS[st]}</span> · expire le{" "}
        {link.expiresAt.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Brazzaville" })}
        {link.type === "representative" && <> · {school[0]?.name ?? "Nouvel établissement"}</>}
        {" · "}départements : {link.departements.length ? link.departements.join(", ") : "tous"}
      </p>
      <div className="grille-2">
        <section className="panneau-admin">
          <h2>Adresse du lien</h2>
          <p>
            <input className="url-lien" readOnly value={url} aria-label="Adresse du lien" />
          </p>
          <div className="qr" dangerouslySetInnerHTML={{ __html: qr }} role="img" aria-label="QR code du lien" />
          <p className="discret">Imprimez ou partagez ce QR code. Seules les personnes qui ont le lien peuvent contribuer.</p>
        </section>
        <section className="panneau-admin">
          <h2>Contributions ({total}{link.maxSubmissions ? ` / ${link.maxSubmissions}` : ""})</h2>
          <ul className="liste-simple">
            {stats.map((s) => (
              <li key={s.status}>
                {S[s.status]} : <b>{s.n}</b>
              </li>
            ))}
          </ul>
          <Link href={`/admin/a-valider?lien=${link.id}`}>Voir la file de validation de ce lien</Link>
        </section>
      </div>
      <LinkActions id={link.id} label={link.label} revoked={!!link.revokedAt} expiresAt={link.expiresAt.toISOString()} rule={ruleSchema.parse(current)} />
      <section className="panneau-admin">
        <h2>Historique de la règle</h2>
        <p className="discret">Un changement de règle s&apos;applique aux contributions pas encore tranchées ; chaque décision garde la version utilisée.</p>
        <table className="tableau tableau--compact">
          <thead>
            <tr>
              <th>Version</th>
              <th>Date</th>
              <th>Mode</th>
              <th>Paramètres</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => (
              <tr key={r.version}>
                <td>v{r.version}</td>
                <td>{r.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })}</td>
                <td>{MODES[r.mode as keyof typeof MODES]}</td>
                <td>
                  Valide : {VALIDATORS[r.validators as keyof typeof VALIDATORS]}
                  {r.mode === "consensus" && (
                    <>
                      {" "}· {r.minMatches} concordantes à {r.threshold} % · position ± {r.positionToleranceM} m · nombres ± {r.numberTolerancePct} % · champs :{" "}
                      {r.requiredFields.map((f) => FIELD_LABELS[f] ?? f).join(", ")} · {ON_CONSENSUS[r.onConsensus as keyof typeof ON_CONSENSUS]}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
