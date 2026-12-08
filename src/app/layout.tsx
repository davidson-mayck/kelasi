import type { Metadata, Viewport } from "next";
import "leaflet/dist/leaflet.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "KELASI · Cartographie des établissements scolaires du Congo", template: "%s · KELASI" },
  description:
    "Trouver un établissement scolaire au Congo, le situer sur la carte et consulter sa fiche : statut, effectifs, résultats aux examens.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f3d2e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
