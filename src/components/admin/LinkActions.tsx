"use client";

import { useState } from "react";
import type { Rule } from "@/lib/links";
import { isoToLocal, localToIso } from "./LinkForm";
import RuleEditor from "./RuleEditor";
import { api } from "./api";

export default function LinkActions({ id, label, revoked, expiresAt, rule }: { id: string; label: string; revoked: boolean; expiresAt: string; rule: Rule }) {
  const [date, setDate] = useState(isoToLocal(new Date(Math.max(Date.parse(expiresAt), Date.now()) + 30 * 86_400_000)));
  const [r, setR] = useState(rule);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(body: unknown, ok: string, go?: (res: { id?: string }) => void) {
    setMsg(null);
    try {
      const res = await api<{ id?: string }>(`/api/admin/links/${id}`, body);
      setMsg({ ok: true, text: ok });
      if (go) go(res);
      else setTimeout(() => window.location.reload(), 500);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  }

  return (
    <section className="panneau-admin">
      <h2>Gérer le lien</h2>
      <div className="ligne-ajout">
        <label className="champ">
          <span>Nouvelle date d&apos;expiration</span>
          <input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {!revoked && (
          <button type="button" className="bouton bouton--secondaire" onClick={() => run({ action: "extend", expiresAt: localToIso(date) }, "Lien prolongé.")}>
            Prolonger
          </button>
        )}
        <button
          type="button"
          className="bouton bouton--secondaire"
          onClick={() => run({ action: "duplicate", expiresAt: localToIso(date), label: `${label} (copie)` }, "Lien dupliqué.", (res) => (window.location.href = `/admin/liens/${res.id}`))}
        >
          Dupliquer
        </button>
        {!revoked && (
          <button
            type="button"
            className="bouton bouton--danger"
            onClick={() => {
              if (confirm("Révoquer ce lien ? Plus personne ne pourra l'utiliser.")) run({ action: "revoke" }, "Lien révoqué.");
            }}
          >
            Révoquer
          </button>
        )}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run({ action: "rule", rule: r }, "Nouvelle version de la règle enregistrée ; elle s'applique aux contributions en attente.");
        }}
      >
        <RuleEditor value={r} onChange={setR} />
        <button className="bouton" type="submit">
          Enregistrer la règle
        </button>
      </form>
      {msg && (
        <p className={msg.ok ? "info" : "erreur"} role="status">
          {msg.text}
        </p>
      )}
    </section>
  );
}
