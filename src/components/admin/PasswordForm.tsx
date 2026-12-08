"use client";

import { useState } from "react";
import { api } from "./api";

export default function PasswordForm({ email, min }: { email: string; min: number }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <form
      className="formulaire panneau-admin"
      onSubmit={async (e) => {
        e.preventDefault();
        setMsg(null);
        try {
          await api("/api/auth/password", { current, next, confirm });
          setMsg({ ok: true, text: "Mot de passe changé. Vos autres sessions ont été fermées." });
          setCurrent("");
          setNext("");
          setConfirm("");
        } catch (err) {
          setMsg({ ok: false, text: (err as Error).message });
        }
      }}
    >
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <label className="champ">
        <span>Mot de passe actuel</span>
        <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
      </label>
      <label className="champ">
        <span>Nouveau mot de passe ({min} caractères au moins)</span>
        <input type="password" autoComplete="new-password" minLength={min} required value={next} onChange={(e) => setNext(e.target.value)} />
      </label>
      <label className="champ">
        <span>Confirmer le nouveau mot de passe</span>
        <input type="password" autoComplete="new-password" minLength={min} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {msg && (
        <p className={msg.ok ? "info" : "erreur"} role="status">
          {msg.text}
        </p>
      )}
      <button className="bouton" type="submit">
        Changer le mot de passe
      </button>
    </form>
  );
}
