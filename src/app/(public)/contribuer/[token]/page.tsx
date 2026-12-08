import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import ContributionForm, { type SchoolOption } from "@/components/ContributionForm";
import { DEPARTEMENTS } from "@/lib/config";
import { EXPIRED_MESSAGE, LINK_TYPES, linkState } from "@/lib/links";
import { linkByToken, submissionCount } from "@/lib/server/contributions";
import { signStamp } from "@/lib/server/crypto";
import { publishedSchools, schoolById } from "@/lib/server/schools";

export const metadata: Metadata = { title: "Contribuer", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default async function Contribuer({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = await linkByToken(token);
  const state = link ? linkState(link, await submissionCount(link.id)) : "revoked";
  if (!link || state !== "active")
    return (
      <section className="conteneur section">
        <h1>Contribuer à KELASI</h1>
        <p className="mention mention--alerte">
          {state === "full" ? "Ce lien a atteint son nombre maximal de contributions. Contactez le MPTEN pour en obtenir un nouveau." : EXPIRED_MESSAGE}
        </p>
      </section>
    );

  const all = await publishedSchools();
  const inScope = all.filter((s) => !link.departements.length || link.departements.includes(s.departement));
  const options: SchoolOption[] = inScope.map((s) => ({
    id: s.id,
    name: s.nom,
    departement: s.departement,
    values: {
      name: s.nom,
      acronym: s.sigle ?? "",
      address: s.adresse ?? "",
      arrondissement: s.arrondissement ? String(s.arrondissement) : "",
      phones: s.telephones.join(" / "),
      email: s.email ?? "",
      hours: s.horaires ?? "",
      capacity: s.capacite != null ? String(s.capacite) : "",
      levels: s.niveaux,
      lyceeLevels: s.lycee?.niveaux ?? "",
      series: (s.lycee?.series ?? []).join(", "),
      collegeLevels: s.college?.niveaux ?? "",
      collegeFilieres: s.college?.filieres ?? "",
      declaredStatus: s.agrement,
      conventionnement: s.conventionnement ?? "",
      agrementDetail: s.agrementDetail ?? "",
      studentsTotal: s.eleves.total != null ? String(s.eleves.total) : "",
      studentsGirls: s.eleves.filles != null ? String(s.eleves.filles) : "",
      teachersTotal: s.enseignants.total != null ? String(s.enseignants.total) : "",
      teachersWomen: s.enseignants.femmes != null ? String(s.enseignants.femmes) : "",
      adminTotal: s.administratif.total != null ? String(s.administratif.total) : "",
      adminWomen: s.administratif.femmes != null ? String(s.administratif.femmes) : "",
      infrastructure: Object.fromEntries(Object.entries(s.infrastructures).map(([k, v]) => [k, v != null ? String(v) : ""])),
    },
  }));
  const types = await db.select().from(schema.infrastructureTypes).orderBy(asc(schema.infrastructureTypes.sortOrder), asc(schema.infrastructureTypes.id));
  let bound: SchoolOption | null = null;
  if (link.type === "representative" && link.schoolId) {
    bound = options.find((o) => o.id === link.schoolId) ?? null;
    if (!bound) {
      const s = await schoolById(link.schoolId);
      bound = s ? { id: s.id, name: s.nom, departement: s.departement, values: { name: s.nom } } : null;
    }
  }

  return (
    <section className="conteneur section contribution">
      <p className="fil">Contribution · {LINK_TYPES[link.type]}</p>
      <h1>{link.label}</h1>
      <ContributionForm
        token={token}
        type={link.type}
        stamp={signStamp(Date.now())}
        schools={link.type === "representative" ? [] : options}
        bound={bound}
        boundNew={link.type === "representative" && !link.schoolId}
        departements={link.departements.length ? link.departements : [...DEPARTEMENTS]}
        infraTypes={types.map((t) => t.label)}
        expiresAt={link.expiresAt.toISOString()}
      />
    </section>
  );
}
