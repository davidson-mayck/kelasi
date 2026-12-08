"use client";

import { useState } from "react";
import { EXTRA_LABELS } from "@/lib/compare";
import { api } from "./api";

export default function Decision({ id, proposed, positionMethod, hasEmail }: { id: string; proposed: Record<string, unknown>; positionMethod: string | null; hasEmail: boolean }) {
  const [mode, setMode] = useState<"none" | "correct" | "reject">("none");
  const [reason, setReason] = useState("");
  const [vals, setVals] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(proposed).filter(([k]) => k !== "infrastructure").map(([k, v]) => [k, v == null ? "" : Array.isArray(v) ? v.join(", ") : String(v)])),
  );
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(body: unknown, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/api/admin/submissions/${id}`, body);
      setMsg({ ok: true, text: ok });
      setTimeout(() => (window.location.href = "/admin/a-valider"), 900);
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function corrected(): Record<string, unknown> {
    const out: Record<string, unknown> = { ...proposed, positionMethod };
    for (const [k, v] of Object.entries(vals)) {
      const orig = proposed[k];
      if (Array.isArray(orig)) out[k] = v.split(",").map((x) => x.trim()).filter(Boolean);
      else if (typeof orig === "number") out[k] = v.trim() === "" ? null : Number(v.replace(/\s/g, ""));
      else out[k] = v.trim() || null;
    }
    return out;
  }

  return (
    <section className="panneau-admin decision">
      <h2>Décision</h2>
      <div className="barre-actions">
        <button type="button" className="bouton" disabled={busy} onClick={() => send({ action: "validate" }, "Validée et publiée.")}>
          Valider
        </button>
        <button type="button" className="bouton bouton--secondaire" disabled={busy} onClick={() => setMode(mode === "correct" ? "none" : "correct")}>
          Corriger puis valider
        </button>
        <button type="button" className="bouton bouton--danger" disabled={busy} onClick={() => setMode(mode === "reject" ? "none" : "reject")}>
          Rejeter
        </button>
      </div>
      {mode === "correct" && (
        <form
          className="grille-champs"
          onSubmit={(e) => {
            e.preventDefault();
            send({ action: "correct", values: corrected() }, "Corrigée, validée et publiée.");
          }}
        >
          {Object.keys(vals).map((k) => (
            <label key={k} className="champ">
              <span>{k === "lat" ? "Latitude" : k === "lng" ? "Longitude" : EXTRA_LABELS[k] ?? k}</span>
              <input value={vals[k]} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} />
            </label>
          ))}
          <div className="pleine">
            <button className="bouton" type="submit" disabled={busy}>
              Valider la version corrigée
            </button>
          </div>
        </form>
      )}
      {mode === "reject" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 3) return setMsg({ ok: false, text: "Le motif du rejet est obligatoire." });
            send({ action: "reject", reason }, "Rejetée.");
          }}
        >
          <label className="champ">
            <span>Motif du rejet (obligatoire){hasEmail ? " : il sera envoyé au contributeur par e-mail" : ""}</span>
            <textarea name="reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button className="bouton bouton--danger" type="submit" disabled={busy}>
            Confirmer le rejet
          </button>
        </form>
      )}
      {msg && (
        <p className={msg.ok ? "info" : "erreur"} role="status">
          {msg.text}
        </p>
      )}
    </section>
  );
}
