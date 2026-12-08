import type { Metadata } from "next";
import ActivateForm from "@/components/admin/ActivateForm";
import { findAccountToken, MIN_PASSWORD } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Choisir un mot de passe" };
export const dynamic = "force-dynamic";

export default async function Activer({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await findAccountToken(token);
  if (!t)
    return (
      <>
        <h1>Lien expiré</h1>
        <p>Ce lien n&apos;est plus valide (il a expiré ou a déjà servi). Demandez un nouveau lien à un administrateur KELASI.</p>
      </>
    );
  return <ActivateForm token={token} email={t.u.email} name={t.u.name} min={MIN_PASSWORD} />;
}
