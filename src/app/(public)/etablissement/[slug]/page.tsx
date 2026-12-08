import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Fiche from "@/components/Fiche";
import Itineraire from "@/components/Itineraire";
import { BadgeStatut } from "@/components/Legende";
import { ARRONDISSEMENTS_BRAZZAVILLE } from "@/lib/config";
import { departementSlug, duDepartement, etablissements, parSlug } from "@/lib/data";
import { moyenneParAnnee } from "@/lib/stats";

type Params = { slug: string };

export const revalidate = 300;
/** Schools published after the build are rendered on first visit, then cached. */
export const dynamicParams = true;

export async function generateStaticParams(): Promise<Params[]> {
  return (await etablissements()).map((e) => ({ slug: e.slug }));
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const e = await parSlug((await params).slug);
  return { title: e ? e.nom : "Établissement", description: e?.adresse ?? undefined };
}

export default async function PageEtablissement({ params }: { params: Promise<Params> }) {
  const e = await parSlug((await params).slug);
  if (!e) notFound();

  const voisins = await duDepartement(e.departement);
  const moyennes = Object.fromEntries(Object.keys(e.examens).map((ex) => [ex, moyenneParAnnee(voisins, ex)]));
  const lieu = [
    e.adresse,
    e.arrondissement && !(e.adresse ?? "").includes(ARRONDISSEMENTS_BRAZZAVILLE[e.arrondissement])
      ? `Arr. ${e.arrondissement} ${ARRONDISSEMENTS_BRAZZAVILLE[e.arrondissement]}`
      : null,
    e.departement,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <article>
      <header className="fiche-entete">
        <div className="fiche-entete__visuel" aria-hidden>
          <span>Photos de l&apos;établissement à venir</span>
        </div>
        <div className="conteneur fiche-entete__texte">
          <p className="fil">
            <Link href="/etablissements">Établissements</Link> /{" "}
            <Link href={`/etablissements/${departementSlug(e.departement)}`}>{e.departement}</Link>
          </p>
          <div className="fiche-entete__badges">
            <BadgeStatut agrement={e.agrement} detail={e.agrementDetail} />
            {e.nature !== "Public" && <span className="badge badge--neutre">{e.conventionnement ?? e.nature}</span>}
            {e.niveaux.map((n) => (
              <span key={n} className="badge badge--neutre">
                {n}
              </span>
            ))}
          </div>
          <h1>{e.nom}</h1>
          <p className="fiche-entete__lieu">{lieu}</p>
          <div className="fiche-entete__actions">
            {e.telephones.map((t) => (
              <a key={t} className="bouton bouton--secondaire" href={`tel:+242${t.replace(/\D/g, "")}`}>
                Appeler le {t}
              </a>
            ))}
            {e.email && (
              <a className="bouton bouton--secondaire" href={`mailto:${e.email}`}>
                {e.email}
              </a>
            )}
            <Itineraire position={e.position} adresse={[e.adresse, e.departement, "Congo"].filter(Boolean).join(", ")} />
          </div>
          {e.position?.approx && (
            <p className="avis">
              Position approximative{" "}
              {e.position.precision === "rue" ? "(placée sur la rue)" : e.position.precision === "quartier" ? "(placée au centre du quartier)" : e.position.precision === "manual" ? "(placée à la main sur la carte)" : ""}, à
              confirmer par un relevé GPS.{e.position.source ? ` Source : ${e.position.source}.` : ""}
            </p>
          )}
          {!e.position && <p className="avis">Cet établissement n&apos;est pas encore placé sur la carte : son adresse n&apos;a pas pu être localisée.</p>}
        </div>
      </header>
      <div className="conteneur section">
        <Fiche e={e} moyennes={moyennes} />
      </div>
    </article>
  );
}
