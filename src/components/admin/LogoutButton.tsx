"use client";

import { api } from "./api";

export default function LogoutButton() {
  return (
    <button
      type="button"
      className="lien lien--clair"
      onClick={async () => {
        await api("/api/auth/logout").catch(() => null);
        window.location.href = "/admin/connexion";
      }}
    >
      Se déconnecter
    </button>
  );
}
