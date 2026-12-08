"use client";

import dynamic from "next/dynamic";

const CarteClient = dynamic(() => import("./Carte"), {
  ssr: false,
  loading: () => <div className="carte carte--chargement">Chargement de la carte…</div>,
});

export default CarteClient;
