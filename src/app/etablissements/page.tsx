import type { Metadata } from "next";
import Link from "next/link";
import { DEPARTEMENTS } from "@/lib/config";
import { departementSlug, etablissements } from "@/lib/data";

export const metadata: Metadata = { title: "Établissements" };

export const revalidate = 300;

export default async function Etablissements() {
  const liste = await etablissements();
  return (
    <section className="conteneur section">
      <h1>Établissements</h1>
      <p className="intro">Choisissez un département pour afficher ses établissements en liste ou sur la carte.</p>
      <div className="departements">
        {DEPARTEMENTS.map((d) => {
          const n = liste.filter((e) => e.departement === d).length;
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
