"use client";

import { useState } from "react";
import { api } from "./api";

type U = { id: string; name: string; email: string; role: "admin" | "agent"; departements: string[]; active: boolean; activated: boolean; lastLoginAt: string | null };

function Deps({ all, value, onChange, name }: { all: string[]; value: string[]; onChange: (v: string[]) => void; name: string }) {
  return (
    <div className="puces">
      {all.map((d) => (
        <label key={d} className={value.includes(d) ? "puce puce--active" : "puce"}>
          <input type="checkbox" name={name} checked={value.includes(d)} onChange={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d])} />
          {d}
        </label>
      ))}
    </div>
  );
}

export default function AccountsManager({ users, departements, meId }: { users: U[]; departements: string[]; meId: string }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"agent" | "admin">("agent");
  const [deps, setDeps] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [editDeps, setEditDeps] = useState<string[]>([]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      setTimeout(() => window.location.reload(), 600);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  return (
    <>
      <section className="panneau-admin">
        <h2>Créer un compte</h2>
        <form
          className="grille-champs"
          onSubmit={(e) => {
            e.preventDefault();
            run(() => api("/api/admin/users", { name, email, role, departements: role === "agent" ? deps : [] }), `Invitation envoyée à ${email}.`);
          }}
        >
          <label className="champ">
            <span>Nom et prénom</span>
            <input name="name" required value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="champ">
            <span>Adresse e-mail</span>
            <input name="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="champ">
            <span>Rôle</span>
            <select name="role" value={role} onChange={(e) => setRole(e.target.value as "agent" | "admin")}>
              <option value="agent">Agent</option>
              <option value="admin">Administrateur</option>
            </select>
          </label>
          {role === "agent" && (
            <fieldset className="champ pleine">
              <legend>Départements attribués</legend>
              <Deps all={departements} value={deps} onChange={setDeps} name="departements" />
            </fieldset>
          )}
          <div className="pleine">
            <button className="bouton" type="submit">
              Créer et envoyer l&apos;invitation
            </button>
          </div>
        </form>
        {msg && (
          <p className={msg.ok ? "info" : "erreur"} role="status">
            {msg.text}
          </p>
        )}
      </section>

      <div className="tableau-defile">
        <table className="tableau">
          <thead>
            <tr>
              <th>Nom</th>
              <th>Rôle</th>
              <th>Départements</th>
              <th>État</th>
              <th>Dernière connexion</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  {u.name}
                  <br />
                  <small>{u.email}</small>
                </td>
                <td>{u.role === "admin" ? "Administrateur" : "Agent"}</td>
                <td>
                  {edit === u.id ? (
                    <>
                      <Deps all={departements} value={editDeps} onChange={setEditDeps} name={`deps-${u.id}`} />
                      <button type="button" className="bouton" onClick={() => run(() => api(`/api/admin/users/${u.id}`, { departements: editDeps }, "PATCH"), "Départements enregistrés.")}>
                        Enregistrer
                      </button>
                    </>
                  ) : u.role === "admin" ? (
                    "Tous"
                  ) : (
                    u.departements.join(", ") || "Aucun"
                  )}
                </td>
                <td>{!u.activated ? <span className="etiquette etiquette--attente">Invitation en attente</span> : u.active ? <span className="etiquette etiquette--ok">Actif</span> : <span className="etiquette etiquette--alerte">Désactivé</span>}</td>
                <td>{u.lastLoginAt ?? "Jamais"}</td>
                <td className="actions-ligne">
                  {u.role === "agent" && edit !== u.id && (
                    <button type="button" className="lien" onClick={() => { setEdit(u.id); setEditDeps(u.departements); }}>
                      Départements
                    </button>
                  )}
                  {!u.activated && (
                    <button type="button" className="lien" onClick={() => run(() => api(`/api/admin/users/${u.id}`, { resendInvite: true }, "PATCH"), "Nouvelle invitation envoyée.")}>
                      Renvoyer l&apos;invitation
                    </button>
                  )}
                  {u.id !== meId && (
                    <button type="button" className="lien" onClick={() => run(() => api(`/api/admin/users/${u.id}`, { active: !u.active }, "PATCH"), u.active ? "Compte désactivé : ses sessions sont fermées." : "Compte réactivé.")}>
                      {u.active ? "Désactiver" : "Réactiver"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
