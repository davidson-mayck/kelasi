import { FORMES, STATUTS, type Forme } from "@/lib/config";
import type { Agrement } from "@/lib/types";

export function Pastille({ couleur, forme = "cercle", taille = 14 }: { couleur: string; forme?: Forme; taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 28 28" aria-hidden className="pastille">
      {forme === "carre" ? (
        <rect x="3" y="3" width="22" height="22" rx="3" fill={couleur} />
      ) : forme === "triangle" ? (
        <path d="M14 2 L26 25 L2 25 Z" fill={couleur} />
      ) : (
        <circle cx="14" cy="14" r="12" fill={couleur} />
      )}
    </svg>
  );
}

export function BadgeStatut({ agrement, detail }: { agrement: Agrement; detail?: string | null }) {
  const s = STATUTS[agrement];
  return (
    <span className="badge" style={{ borderColor: s.color, color: s.color }}>
      <Pastille couleur={s.color} taille={10} />
      {s.label}
      {detail && agrement === "agree" ? ` · ${detail.toLowerCase()}` : ""}
    </span>
  );
}

export default function Legende({ statuts }: { statuts?: Agrement[] }) {
  const liste = statuts ?? (Object.keys(STATUTS) as Agrement[]);
  return (
    <div className="legende" aria-label="Légende de la carte">
      <div className="legende__groupe">
        <span className="legende__titre">Couleur : statut</span>
        {liste.map((k) => (
          <span key={k} className="legende__item">
            <Pastille couleur={STATUTS[k].color} />
            {STATUTS[k].label}
          </span>
        ))}
      </div>
      <div className="legende__groupe">
        <span className="legende__titre">Forme : type</span>
        {(Object.keys(FORMES) as Forme[]).map((f) => (
          <span key={f} className="legende__item">
            <Pastille couleur="#374151" forme={f} />
            {FORMES[f]}
          </span>
        ))}
      </div>
    </div>
  );
}
