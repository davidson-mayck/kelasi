import type { Metadata } from "next";

export const metadata: Metadata = { title: "Formations" };

export default function Formations() {
  return (
    <section className="conteneur section">
      <h1>Formations</h1>
      <p className="intro">
        Ce catalogue présentera les centres de formation professionnelle, d&apos;apprentissage et d&apos;alphabétisation des 15
        départements, classés par nom, type de formation et diplôme délivré (BET, CAP, BEP, BTS, attestation de qualification).
      </p>
      <p className="vide">
        Les données des centres de formation de Brazzaville sont en cours de collecte auprès de la DEPETP. Elles seront publiées ici dès
        leur réception.
      </p>
    </section>
  );
}
