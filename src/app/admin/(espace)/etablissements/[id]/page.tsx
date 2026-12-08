import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import ArchiveButton from "@/components/admin/ArchiveButton";
import History from "@/components/admin/History";
import SchoolForm from "@/components/admin/SchoolForm";
import { can } from "@/lib/auth/permissions";
import { DEPARTEMENTS, STATUTS } from "@/lib/config";
import { requirePage } from "@/lib/server/auth";
import { schoolById } from "@/lib/server/schools";
import { formValues } from "@/lib/school-form";

export const metadata = { title: "Fiche établissement" };

export default async function Edition({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const e = await schoolById(id);
  if (!e) notFound();
  const u = await requirePage("school.edit", e.departement);
  const [types, history] = await Promise.all([
    db.select().from(schema.infrastructureTypes).orderBy(asc(schema.infrastructureTypes.sortOrder), asc(schema.infrastructureTypes.id)),
    db.select().from(schema.auditLog).where(and(eq(schema.auditLog.entity, "school"), eq(schema.auditLog.entityId, e.id))).orderBy(desc(schema.auditLog.id)).limit(100),
  ]);
  const deps = u.role === "admin" ? [...DEPARTEMENTS] : u.departements;
  return (
    <>
      <p className="fil">
        <Link href="/admin/etablissements">Établissements</Link> / {e.departement}
      </p>
      <div className="titre-actions">
        <h1>{e.nom}</h1>
        <div className="actions">
          {e.status === "published" && (
            <Link className="bouton bouton--secondaire" href={`/etablissement/${e.slug}`} target="_blank">
              Voir la fiche publique
            </Link>
          )}
          <Link className="bouton bouton--secondaire" href={`/admin/etablissements/${e.id}/position`}>
            Position
          </Link>
          {can(u, "school.archive") && <ArchiveButton id={e.id} archived={e.status === "archived"} />}
        </div>
      </div>
      <p>
        <span className="etiquette">{{ published: "Publié", draft: "Brouillon", archived: "Archivé" }[e.status]}</span>{" "}
        <i className="puce-couleur" style={{ background: STATUTS[e.agrement].color }} /> {STATUTS[e.agrement].label} ·{" "}
        {e.position ? (e.position.approx ? "Position approximative" : "Position GPS") : "Sans position"}
      </p>
      <div className="mise-en-page-fiche">
        {e.status === "archived" ? (
          <p className="mention">Établissement archivé : il n&apos;apparaît plus sur le portail. Restaurez-le pour le modifier.</p>
        ) : (
          <SchoolForm id={e.id} initial={formValues(e)} departements={deps} infraTypes={types.map((t) => t.label)} canAddInfra={u.role === "admin"} published={e.status === "published"} />
        )}
        <History entries={history} />
      </div>
    </>
  );
}
