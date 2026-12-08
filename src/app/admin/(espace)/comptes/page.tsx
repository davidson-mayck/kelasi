import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import AccountsManager from "@/components/admin/AccountsManager";
import { DEPARTEMENTS } from "@/lib/config";
import { requirePage } from "@/lib/server/auth";

export const metadata = { title: "Comptes" };

export default async function Comptes() {
  const me = await requirePage("users.manage");
  const users = await db.select().from(schema.users).orderBy(asc(schema.users.role), asc(schema.users.name));
  return (
    <>
      <h1>Comptes</h1>
      <p className="discret">
        Deux rôles : administrateur (tout) et agent (ses départements). L&apos;invitation part par e-mail avec un lien valable 72 heures ; aucun mot de passe n&apos;est
        jamais envoyé.
      </p>
      <AccountsManager
        meId={me.id}
        departements={[...DEPARTEMENTS]}
        users={users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          departements: u.departements,
          active: u.active,
          activated: !!u.passwordHash,
          lastLoginAt: u.lastLoginAt?.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" }) ?? null,
        }))}
      />
    </>
  );
}
