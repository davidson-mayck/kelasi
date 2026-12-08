import type { Metadata } from "next";

export const metadata: Metadata = { title: "Actualités" };

const BLOCS = [
  {
    titre: "Établissements créés au cours des deux dernières années",
    attente: "Les dates de création des établissements ne figurent pas encore dans la base transmise.",
  },
  {
    titre: "Établissements agréés pendant l'année scolaire en cours",
    attente: "Les numéros et dates des arrêtés d'agrément ne figurent pas encore dans la base transmise.",
  },
  {
    titre: "Nouveaux centres de formation professionnelle",
    attente: "Les centres de formation seront publiés dès réception de leurs données.",
  },
];

export default function Actualites() {
  return (
    <section className="conteneur section">
      <h1>Actualités</h1>
      <p className="intro">L&apos;actualité réglementaire et cartographique du système éducatif.</p>
      <div className="blocs">
        {BLOCS.map((b) => (
          <section key={b.titre} className="bloc">
            <h2>{b.titre}</h2>
            <p className="discret">{b.attente}</p>
          </section>
        ))}
      </div>
    </section>
  );
}
