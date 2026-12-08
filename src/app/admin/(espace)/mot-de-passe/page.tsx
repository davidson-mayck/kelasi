import PasswordForm from "@/components/admin/PasswordForm";
import { MIN_PASSWORD, requirePage } from "@/lib/server/auth";

export const metadata = { title: "Mot de passe" };

export default async function MotDePasse() {
  const u = await requirePage("account.self");
  return (
    <>
      <h1>Changer mon mot de passe</h1>
      <PasswordForm email={u.email} min={MIN_PASSWORD} />
    </>
  );
}
