"use client";

import { api } from "./api";

export default function ArchiveButton({ id, archived }: { id: string; archived: boolean }) {
  return (
    <button
      type="button"
      className="bouton bouton--danger"
      onClick={async () => {
        if (!archived && !confirm("Archiver cet établissement ? Il disparaîtra du portail public.")) return;
        try {
          await api(`/api/admin/schools/${id}/archive`, { archived: !archived });
          window.location.reload();
        } catch (e) {
          alert((e as Error).message);
        }
      }}
    >
      {archived ? "Restaurer" : "Archiver"}
    </button>
  );
}
