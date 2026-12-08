"use client";

import dynamic from "next/dynamic";

const MapPickerClient = dynamic(() => import("./MapPicker"), {
  ssr: false,
  loading: () => <div className="carte carte--chargement">Chargement de la carte…</div>,
});

export default MapPickerClient;
