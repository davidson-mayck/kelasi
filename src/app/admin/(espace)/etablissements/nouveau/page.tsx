import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import SchoolForm from "@/components/admin/SchoolForm";
import { DEPARTEMENTS } from "@/lib/config";
import { requirePage } from "@/lib/server/auth";
import { formValues } from "@/lib/school-form";

export const metadata = { title: "Ajouter un établissement" };

export default async function Nouveau() {
  const u = await requirePage("school.create");
  const types = await db.select().from(schema.infrastructureTypes).orderBy(asc(schema.infrastructureTypes.sortOrder), asc(schema.infrastructureTypes.id));
  const deps = u.role === "admin" ? [...DEPARTEMENTS] : u.departements;
  return (
    <>
      <h1>Ajouter un établissement</h1>
      <p className="discret">Une fois publié, l&apos;établissement apparaît sur le portail en moins d&apos;une minute. Placez-le ensuite sur la carte.</p>
      <SchoolForm id={null} initial={formValues(null, deps.length === 1 ? deps[0] : "")} departements={deps} infraTypes={types.map((t) => t.label)} canAddInfra={u.role === "admin"} published={false} />
    </>
  );
}
