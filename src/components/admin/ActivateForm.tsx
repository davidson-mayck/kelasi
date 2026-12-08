"use client";

import { useState } from "react";
import { api } from "./api";

export default function ActivateForm({ token, email, name, min }: { token: string; email: string; name: string; min: number }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState(false);

  async function soumettre(ev: React.FormEvent) {
    ev.preventDefault();
    setErreur(null);
    if (password.length < min) return setErreur(`Le mot de passe doit contenir au moins ${min} caractères.`);
    if (password !== confirm) return setErreur("Les deux mots de passe ne correspondent pas.");
    try {
      await api("/api/auth/activate", { token, password, confirm });
      setFait(true);
    } catch (e) {
      setErreur((e as Error).message);
    }
  }

  if (fait)
    return (
      <>
        <h1>Mot de passe enregistré</h1>
        <p>Votre compte est prêt.</p>
        <a className="bouton" href="/admin/connexion">
          Se connecter
        </a>
      </>
    );

  return (
    <form onSubmit={soumettre} className="formulaire" noValidate>
      <h1>Choisir votre mot de passe</h1>
      <p className="discret">
        {name} ({email}). Au moins {min} caractères. Une phrase de plusieurs mots est facile à retenir et difficile à deviner.
      </p>
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <label>
        <span>Mot de passe</span>
        <input type="password" autoComplete="new-password" minLength={min} required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <label>
        <span>Confirmer le mot de passe</span>
        <input type="password" autoComplete="new-password" minLength={min} required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </label>
      {erreur && (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      )}
      <button type="submit" className="bouton">
        Enregistrer
      </button>
    </form>
  );
}
