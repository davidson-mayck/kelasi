import type { Metadata } from "next";
import Link from "next/link";
import { DEPARTEMENTS } from "@/lib/config";
import { departementSlug, duDepartement } from "@/lib/data";

export const metadata: Metadata = { title: "Établissements" };

export default function Etablissements() {
  return (
    <section className="conteneur section">
      <h1>Établissements</h1>
      <p className="intro">Choisissez un département pour afficher ses établissements en liste ou sur la carte.</p>
      <div className="departements">
        {DEPARTEMENTS.map((d) => {
          const n = duDepartement(d).length;
          return (
            <Link key={d} href={`/etablissements/${departementSlug(d)}`} className={n ? "departement" : "departement departement--vide"}>
              <span>{d}</span>
              <small>{n ? `${n} établissement${n > 1 ? "s" : ""}` : "Données à venir"}</small>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
