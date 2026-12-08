"use client";

import { useState } from "react";
import { api } from "./api";

export default function LoginForm() {
  const [etape, setEtape] = useState<"motdepasse" | "code">("motdepasse");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function soumettre(ev: React.FormEvent) {
    ev.preventDefault();
    setErreur(null);
    setEnvoi(true);
    try {
      if (etape === "motdepasse") {
        await api("/api/auth/login", { email, password });
        setPassword("");
        setEtape("code");
      } else {
        await api("/api/auth/otp", { code });
        window.location.href = "/admin";
      }
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form onSubmit={soumettre} className="formulaire" noValidate>
      <h1>{etape === "motdepasse" ? "Connexion" : "Code de connexion"}</h1>
      {etape === "motdepasse" ? (
        <>
          <label>
            <span>Adresse e-mail</span>
            <input type="email" name="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            <span>Mot de passe</span>
            <input type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        </>
      ) : (
        <>
          <p className="discret">Un code à 6 chiffres vient d&apos;être envoyé à {email}. Il est valable 10 minutes.</p>
          <label>
            <span>Code reçu par e-mail</span>
            <input
              type="text"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              autoFocus
            />
          </label>
        </>
      )}
      {erreur && (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      )}
      <button type="submit" className="bouton" disabled={envoi}>
        {envoi ? "Patientez…" : etape === "motdepasse" ? "Continuer" : "Se connecter"}
      </button>
      {etape === "code" && (
        <button type="button" className="lien" onClick={() => { setEtape("motdepasse"); setCode(""); setErreur(null); }}>
          Recommencer
        </button>
      )}
    </form>
  );
}
