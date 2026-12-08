"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LIENS = [
  { href: "/", label: "Accueil" },
  { href: "/etablissements", label: "Établissements" },
  { href: "/formations", label: "Formations" },
  { href: "/actualites", label: "Actualités" },
];

export default function Nav() {
  const chemin = usePathname();
  return (
    <nav className="nav" aria-label="Navigation principale">
      <div className="conteneur nav__liste">
        {LIENS.map((l) => {
          const actif = l.href === "/" ? chemin === "/" : chemin.startsWith(l.href) || (l.href === "/etablissements" && chemin.startsWith("/etablissement/"));
          return (
            <Link key={l.href} href={l.href} className={actif ? "nav__lien nav__lien--actif" : "nav__lien"} aria-current={actif ? "page" : undefined}>
              {l.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
