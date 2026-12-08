import { EXTRA_LABELS as FIELD_LABELS } from "@/lib/compare";

type Entry = { id: number; at: Date; actorLabel: string; action: string; changes: unknown };

export const ACTION_LABELS: Record<string, string> = {
  "school.create": "Création",
  "school.update": "Modification",
  "school.import": "Import de la feuille",
  "school.import_update": "Mise à jour par import",
  "school.position": "Position",
  "school.archive": "Archivage",
  "school.restore": "Restauration",
  "school.update_from_contribution": "Contribution validée",
  "school.create_from_contribution": "Création par contribution",
  "consensus.publish": "Publication par consensus",
  "consensus.queue": "Consensus envoyé à la validation",
  "submission.create": "Contribution reçue",
  "submission.validate": "Contribution validée",
  "submission.correct_validate": "Contribution corrigée et validée",
  "submission.reject": "Contribution rejetée",
  "user.create": "Création de compte",
  "user.update": "Modification de compte",
  "user.activate": "Réactivation de compte",
  "user.deactivate": "Désactivation de compte",
  "user.invite_resent": "Nouvelle invitation",
  "user.invite_completed": "Invitation acceptée",
  "user.setup_completed": "Compte administrateur initialisé",
  "user.create_initial_admin": "Création du premier administrateur",
  "user.password_changed": "Changement de mot de passe",
  "auth.login": "Connexion",
  "auth.failed": "Échec de connexion",
  "auth.locked": "Compte verrouillé (5 échecs)",
  "link.create": "Création de lien",
  "link.extend": "Prolongation de lien",
  "link.revoke": "Révocation de lien",
  "link.duplicate": "Duplication de lien",
  "link.rule_change": "Changement de règle",
};

export const fmt = (v: unknown): string => {
  if (v == null || v === "") return "∅";
  if (Array.isArray(v)) return v.length ? v.map(fmt).join(", ") : "∅";
  if (typeof v === "boolean") return v ? "oui" : "non";
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("lat" in o && "lng" in o) return `${Number(o.lat).toFixed(5)}, ${Number(o.lng).toFixed(5)}${o.approximate ? " (approximative)" : ""}${o.precision ? ` · ${o.precision}` : ""}`;
    return JSON.stringify(v);
  }
  return String(v);
};

export function Changes({ changes }: { changes: unknown }) {
  if (!Array.isArray(changes) || !changes.length) return null;
  return (
    <table className="tableau tableau--compact">
      <thead>
        <tr>
          <th>Champ</th>
          <th>Avant</th>
          <th>Après</th>
        </tr>
      </thead>
      <tbody>
        {(changes as { field: string; before: unknown; after: unknown }[]).map((c, i) => (
          <tr key={i}>
            <td>{FIELD_LABELS[c.field] ?? c.field}</td>
            <td className="avant">{fmt(c.before)}</td>
            <td className="apres">{fmt(c.after)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function History({ entries }: { entries: Entry[] }) {
  return (
    <aside className="panneau-admin historique">
      <h2>Historique</h2>
      {entries.length === 0 && <p className="discret">Aucune modification enregistrée.</p>}
      <ol>
        {entries.map((e) => (
          <li key={e.id}>
            <p>
              <b>{ACTION_LABELS[e.action] ?? e.action}</b> · {e.at.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Brazzaville" })}
              <br />
              <small>{e.actorLabel}</small>
            </p>
            <details>
              <summary>Détail</summary>
              <Changes changes={e.changes} />
            </details>
          </li>
        ))}
      </ol>
    </aside>
  );
}
