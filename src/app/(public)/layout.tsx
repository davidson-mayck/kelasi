import Link from "next/link";
import { MINISTERES } from "@/lib/config";
import Nav from "@/components/Nav";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
        <div className="drapeau" aria-hidden />
        <header className="entete">
          <div className="entete__haut conteneur">
            <Link href="/" className="marque" aria-label="KELASI, accueil">
              <span className="marque__nom">KELASI</span>
              <span className="marque__sous">République du Congo · Cartographie scolaire</span>
            </Link>
            <span className="badge-beta">Version bêta</span>
          </div>
          <div className="ministeres conteneur" aria-label="Ministères de tutelle">
            {MINISTERES.map((m) => (
              <div key={m.sigle} className="ministere">
                <span className="ministere__sigle">{m.sigle}</span>
                <span className="ministere__nom">{m.nom}</span>
                {m.url && (
                  <a className="ministere__lien" href={m.url} target="_blank" rel="noopener noreferrer">
                    Découvrir
                  </a>
                )}
              </div>
            ))}
          </div>
          <Nav />
        </header>
        <main id="contenu">{children}</main>
        <footer className="pied">
          <div className="conteneur">
            <p>
              KELASI est une plateforme du MEPPSA, du METP et du MES, conçue et maintenue par le Ministère des Postes, des
              Télécommunications et de l&apos;Économie Numérique (MPTEN).
            </p>
            <p className="discret">
              Version bêta. Données : base des établissements d&apos;enseignement technique et professionnel de
              Brazzaville (METP, DEPETP), corrigée en octobre 2026. Signalez une erreur au MPTEN.
            </p>
          </div>
        </footer>
    </>
  );
}
