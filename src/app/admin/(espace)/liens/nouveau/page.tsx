import { asc, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import LinkForm from "@/components/admin/LinkForm";
import { DEPARTEMENTS } from "@/lib/config";
import { requirePage } from "@/lib/server/auth";

export const metadata = { title: "Nouveau lien de contribution" };

export default async function NouveauLien() {
  await requirePage("links.manage");
  const schools = await db
    .select({ id: schema.schools.id, name: schema.schools.name, departement: schema.schools.departement })
    .from(schema.schools)
    .where(ne(schema.schools.status, "archived"))
    .orderBy(asc(schema.schools.name));
  return (
    <>
      <h1>Nouveau lien de contribution</h1>
      <LinkForm departements={[...DEPARTEMENTS]} schools={schools} />
    </>
  );
}
