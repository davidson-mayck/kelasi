"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function AdminNav({ admin, queued }: { admin: boolean; queued: number }) {
  const path = usePathname();
  const liens = [
    { href: "/admin", label: "Tableau de bord" },
    { href: "/admin/etablissements", label: "Établissements" },
    { href: "/admin/a-valider", label: `À valider${queued ? ` (${queued})` : ""}` },
    ...(admin ? [{ href: "/admin/liens", label: "Liens de contribution" }, { href: "/admin/comptes", label: "Comptes" }] : []),
    { href: "/admin/journal", label: "Journal" },
  ];
  return (
    <nav className="admin__nav" aria-label="Navigation de l'espace de gestion">
      {liens.map((l) => {
        const actif = l.href === "/admin" ? path === "/admin" : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} className={actif ? "actif" : ""} aria-current={actif ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
