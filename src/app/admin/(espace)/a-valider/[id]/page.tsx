import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import Decision from "@/components/admin/Decision";
import { canValidateForRule } from "@/lib/auth/permissions";
import { distanceM, FIELD_LABELS } from "@/lib/consensus";
import { differs, EXTRA_LABELS, publishedValue, show } from "@/lib/compare";
import { LINK_TYPES, VALIDATORS } from "@/lib/links";
import { requirePage } from "@/lib/server/auth";
import { ruleOf } from "@/lib/server/contributions";
import { schoolById } from "@/lib/server/schools";

export const metadata = { title: "Contribution à valider" };

type Decided = { kind?: string; memberIds?: string[]; consolidated?: Record<string, unknown>; unresolved?: string[]; ruleVersion?: number; outcome?: string; decidedBy?: string };

export default async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [row] = await db.select().from(schema.submissions).where(eq(schema.submissions.id, id)).limit(1);
  if (!row) notFound();
  const u = await requirePage("submission.decide", row.departement);
  const [link] = await db.select().from(schema.contributionLinks).where(eq(schema.contributionLinks.id, row.linkId)).limit(1);
  const rule = await ruleOf(db, link.id);
  const school = row.schoolId ? await schoolById(row.schoolId) : null;
  const decision = row.decision as Decided | null;
  const consensus = decision?.kind === "consensus";
  const members = consensus ? await db.select().from(schema.submissions).where(inArray(schema.submissions.id, decision!.memberIds ?? [])) : [row];
  const proposed: Record<string, unknown> = consensus ? { ...(decision!.consolidated ?? {}) } : { ...(row.payload as Record<string, unknown>), lat: row.lat, lng: row.lng };
  const keys = Object.keys(proposed).filter((k) => k !== "lat" && k !== "lng");
  const pos = typeof proposed.lat === "number" ? { lat: proposed.lat as number, lng: proposed.lng as number } : null;
  const dist = pos && school?.position ? Math.round(distanceM(pos, school.position)) : null;
  const open = row.status === "queued" || row.status === "awaiting_consensus";
  const allowed = canValidateForRule(u, rule.validators);
  const contact = (m: typeof row) => m.contact as { name?: string; phone?: string; function?: string; email?: string } | null;
  const files = members.flatMap((m) => ((m.files as { key: string; type: string }[]) ?? []).map((f) => ({ ...f, sub: m.id })));

  return (
    <>
      <p className="fil">
        <Link href="/admin/a-valider">À valider</Link> / {school?.nom ?? (proposed.name as string) ?? "Contribution"}
      </p>
      <h1>{school ? school.nom : `École absente de la carte : ${String(proposed.name ?? "sans nom")}`}</h1>
      <p>
        Reçue le {row.createdAt.toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Brazzaville" })} par le {LINK_TYPES[link.type].toLowerCase()} « {link.label} » · {row.departement}
        {consensus && ` · consensus de ${members.length} contributions (règle v${decision!.ruleVersion})`}
        {row.status !== "queued" && row.status !== "awaiting_consensus" && ` · ${{ validated: "validée", rejected: "rejetée", grouped: "regroupée" }[row.status as "validated"]}`}
      </p>
      {row.status === "awaiting_consensus" && <p className="info">En attente de consensus : pas encore assez de contributions concordantes. Vous pouvez la valider à la main.</p>}
      {consensus && decision!.unresolved?.length ? <p className="info">Champs sans accord suffisant (non repris) : {decision!.unresolved.map((f) => FIELD_LABELS[f] ?? f).join(", ")}.</p> : null}
      <div className="tableau-defile">
        <table className="tableau comparaison">
          <thead>
            <tr>
              <th>Champ</th>
              <th>Publié</th>
              <th>Proposé</th>
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const a = publishedValue(school, k);
              const b = proposed[k];
              const d = differs(k, a, b);
              return (
                <tr key={k} className={d ? "different" : ""}>
                  <th>{EXTRA_LABELS[k] ?? k}</th>
                  <td>{show(k, a)}</td>
                  <td>
                    {show(k, b)}
                    {d && <span className="sr"> (différent)</span>}
                  </td>
                </tr>
              );
            })}
            <tr className={pos && (!school?.position || (dist ?? 0) > 20) ? "different" : ""}>
              <th>Position</th>
              <td>{school?.position ? `${school.position.lat.toFixed(5)}, ${school.position.lng.toFixed(5)}${school.position.approx ? " (approximative)" : " (GPS)"}` : "—"}</td>
              <td>
                {pos ? `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}` : "—"}
                {pos && !consensus && ` · ${row.positionMethod === "gps" ? `GPS de l'appareil${row.gpsAccuracy ? ` (± ${Math.round(row.gpsAccuracy)} m)` : ""}` : "placée sur la carte"}`}
                {dist != null && ` · à ${dist.toLocaleString("fr-FR")} m de la position publiée`}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section className="panneau-admin">
        <h2>Contributeur{members.length > 1 ? "s" : ""} (jamais publié)</h2>
        <ul className="liste-simple">
          {members.map((m) => {
            const c = contact(m);
            return (
              <li key={m.id}>
                {c ? [c.name, c.function, c.phone, c.email].filter(Boolean).join(" · ") : "Anonyme"} <small className="discret">({m.createdAt.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })})</small>
              </li>
            );
          })}
        </ul>
        {files.length > 0 && (
          <div className="pieces">
            {files.map((f) =>
              f.type === "application/pdf" ? (
                <a key={f.key} className="bouton bouton--secondaire" href={`/api/admin/fichiers?submission=${f.sub}&key=${encodeURIComponent(f.key)}`} target="_blank">
                  Document d&apos;agrément (PDF)
                </a>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <a key={f.key} href={`/api/admin/fichiers?submission=${f.sub}&key=${encodeURIComponent(f.key)}`} target="_blank">
                  <img src={`/api/admin/fichiers?submission=${f.sub}&key=${encodeURIComponent(f.key)}`} alt="Photo envoyée avec la contribution" width={160} height={120} />
                </a>
              ),
            )}
          </div>
        )}
      </section>

      {open ? (
        allowed ? (
          <Decision id={row.id} proposed={proposed} positionMethod={row.positionMethod} hasEmail={members.some((m) => !!contact(m)?.email)} />
        ) : (
          <p className="mention">La règle de ce lien réserve la validation : {VALIDATORS[rule.validators as keyof typeof VALIDATORS].toLowerCase()}.</p>
        )
      ) : (
        <p className="mention">
          Décision : {decision?.outcome ?? row.status}
          {row.rejectReason ? ` · motif : ${row.rejectReason}` : ""}
          {decision?.decidedBy ? ` · par ${decision.decidedBy}` : ""}
          {decision?.ruleVersion ? ` · règle v${decision.ruleVersion}` : ""}
        </p>
      )}
    </>
  );
}
