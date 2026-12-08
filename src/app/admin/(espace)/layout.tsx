import type { Metadata } from "next";
import Link from "next/link";
import { and, inArray } from "drizzle-orm";
import { db, schema } from "@/db";
import AdminNav from "@/components/admin/AdminNav";
import LogoutButton from "@/components/admin/LogoutButton";
import { requirePage } from "@/lib/server/auth";
import { deptScope } from "@/lib/server/scope";

export const metadata: Metadata = { title: { default: "Espace de gestion", template: "%s · Gestion KELASI" }, robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EspaceLayout({ children }: { children: React.ReactNode }) {
  const u = await requirePage();
  const queued = await db
    .select({ id: schema.submissions.id })
    .from(schema.submissions)
    .where(and(inArray(schema.submissions.status, ["queued"]), deptScope(u, schema.submissions.departement)));
  return (
    <div className="admin">
      <div className="drapeau" aria-hidden />
      <header className="admin__entete">
        <div className="admin__barre">
          <Link href="/admin" className="admin__marque">
            KELASI <span>Gestion</span>
          </Link>
          <div className="admin__compte">
            <span>
              {u.name} · {u.role === "admin" ? "Administrateur" : `Agent (${u.departements.join(", ")})`}
            </span>
            <Link href="/admin/mot-de-passe">Mot de passe</Link>
            <Link href="/" target="_blank">
              Portail public
            </Link>
            <LogoutButton />
          </div>
        </div>
        <AdminNav admin={u.role === "admin"} queued={queued.length} />
      </header>
      <main id="contenu" className="admin__contenu">
        {children}
      </main>
    </div>
  );
}
