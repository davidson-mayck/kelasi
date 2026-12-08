import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import Explorateur from "@/components/Explorateur";
import { DEPARTEMENTS } from "@/lib/config";
import { departementDepuisSlug, departementSlug, duDepartement } from "@/lib/data";

type Params = { departement: string };

export const revalidate = 300;

export function generateStaticParams(): Params[] {
  return DEPARTEMENTS.map((d) => ({ departement: departementSlug(d) }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const d = departementDepuisSlug((await params).departement);
  return { title: d ? `Établissements · ${d}` : "Établissements" };
}

export default async function PageDepartement({ params }: { params: Promise<Params> }) {
  const d = departementDepuisSlug((await params).departement);
  if (!d) notFound();
  const liste = await duDepartement(d);

  return (
    <section className="conteneur section">
      <p className="fil">
        <Link href="/etablissements">Établissements</Link> / {d}
      </p>
      <h1>{d}</h1>
      {liste.length === 0 ? (
        <p className="vide">
          Aucun établissement n&apos;est encore publié pour ce département. Les données seront intégrées dès leur transmission par
          les ministères de tutelle.
        </p>
      ) : (
        <Suspense fallback={<p>Chargement…</p>}>
          <Explorateur etablissements={liste} departement={d} />
        </Suspense>
      )}
    </section>
  );
}
