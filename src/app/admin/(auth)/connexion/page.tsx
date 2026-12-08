import type { Metadata } from "next";
import { redirect } from "next/navigation";
import LoginForm from "@/components/admin/LoginForm";
import { currentUser, ensureInitialAdmin } from "@/lib/server/auth";

export const metadata: Metadata = { title: "Connexion" };
export const dynamic = "force-dynamic";

export default async function Connexion() {
  if (await currentUser()) redirect("/admin");
  await ensureInitialAdmin();
  return <LoginForm />;
}
