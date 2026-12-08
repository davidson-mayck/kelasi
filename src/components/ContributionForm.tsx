"use client";

import { useMemo, useRef, useState } from "react";
import MapPickerClient from "./MapPickerClient";
import type { LatLng } from "./MapPicker";
import { ARRONDISSEMENTS_BRAZZAVILLE, CENTRE_BRAZZAVILLE, CENTRE_CONGO, NIVEAUX, NIVEAU_LIBELLES } from "@/lib/config";
import { DECLARED_STATUSES, type LinkType } from "@/lib/links";

export type SchoolOption = { id: string; name: string; departement: string; values: Record<string, unknown> };

const MAX_PHOTOS = 4;
const MAX_PHOTO_BYTES = 500 * 1024;

/** Resizes and re-encodes a photo on the phone until it weighs at most 500 KB (JPEG). */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  let maxSide = 1600;
  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of [0.82, 0.7, 0.58, 0.46]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
      if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
    }
    maxSide = Math.round(maxSide * 0.75);
  }
  throw new Error("Photo impossible à réduire à 500 Ko.");
}

type V = Record<string, string | string[] | Record<string, string>>;

export default function ContributionForm({
  token,
  type,
  stamp,
  schools,
  bound,
  boundNew,
  departements,
  infraTypes,
  expiresAt,
}: {
  token: string;
  type: LinkType;
  stamp: string;
  schools: SchoolOption[];
  bound: SchoolOption | null;
  boundNew: boolean;
  departements: string[];
  infraTypes: string[];
  expiresAt: string;
}) {
  const full = type !== "public";
  const [schoolId, setSchoolId] = useState<string>(bound ? bound.id : boundNew ? "new" : "");
  const initial = (o: SchoolOption | null): V => {
    if (!o) return { levels: [], infrastructure: {}, departement: departements.length === 1 ? departements[0] : "" };
    if (!full) return { name: o.name, levels: [], infrastructure: {}, departement: o.departement };
    return { ...(o.values as V), departement: o.departement };
  };
  const [v, setV] = useState<V>(() => initial(bound));
  const [point, setPoint] = useState<LatLng | null>(null);
  const [method, setMethod] = useState<"gps" | "map" | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [pdf, setPdf] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const honeypot = useRef<HTMLInputElement>(null);

  const isNew = schoolId === "new";
  const selected = useMemo(() => schools.find((s) => s.id === schoolId) ?? bound, [schools, schoolId, bound]);
  const departement = isNew ? (v.departement as string) : selected?.departement;
  const set = (k: string, val: V[string]) => setV((x) => ({ ...x, [k]: val }));
  const s = (k: string) => (typeof v[k] === "string" ? (v[k] as string) : "");

  function pick(id: string) {
    setSchoolId(id);
    setV(initial(schools.find((o) => o.id === id) ?? null));
  }

  function gps() {
    setErr(null);
    if (!("geolocation" in navigator)) return setErr("Cet appareil ne fournit pas de position.");
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGpsBusy(false);
        setPoint({ lat: p.coords.latitude, lng: p.coords.longitude });
        setMethod("gps");
        setAccuracy(p.coords.accuracy);
      },
      (e) => {
        setGpsBusy(false);
        setErr(e.code === 1 ? "Autorisez l'accès à votre position dans le navigateur, puis réessayez." : "Position indisponible. Réessayez à l'extérieur, près de l'établissement.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  }

  async function addPhotos(files: FileList | null) {
    if (!files) return;
    setErr(null);
    try {
      const next = [...photos];
      for (const f of Array.from(files)) {
        if (next.length >= MAX_PHOTOS) break;
        if (!/^image\//.test(f.type)) continue;
        next.push(await compress(f));
      }
      setPhotos(next);
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function submit(ev: React.FormEvent) {
    ev.preventDefault();
    setErr(null);
    if (!schoolId) return setErr("Choisissez un établissement ou « École absente de la carte ».");
    if (type === "field_agent" && method !== "gps") return setErr("La position GPS de l'appareil est obligatoire : touchez « Utiliser ma position ».");
    const list = (k: string) => s(k).split(/[\/,;]/).map((x) => x.trim()).filter(Boolean);
    const data = {
      ...Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")),
      schoolId,
      phones: list("phones"),
      series: list("series"),
      levels: v.levels,
      infrastructure: v.infrastructure,
      departement: departement || null,
      lat: point?.lat ?? null,
      lng: point?.lng ?? null,
      gpsAccuracy: method === "gps" ? accuracy : null,
      positionMethod: method,
      stamp,
      website: honeypot.current?.value ?? "",
    };
    const fd = new FormData();
    fd.set("data", JSON.stringify(data));
    photos.forEach((p, i) => fd.append("photos", p, `photo-${i + 1}.jpg`));
    if (pdf) fd.set("agrement", pdf);
    setBusy(true);
    try {
      const res = await fetch(`/api/contribuer/${token}`, { method: "POST", body: fd, credentials: "same-origin" });
      const json = (await res.json().catch(() => ({}))) as { error?: string; outcome?: string };
      if (!res.ok) throw new Error(json.error ?? "Envoi impossible. Réessayez.");
      setDone(
        json.outcome === "published"
          ? "Merci ! Votre contribution confirme celles d'autres personnes : la fiche a été mise à jour."
          : json.outcome === "queued"
            ? "Merci ! Votre contribution a été transmise à un agent du ministère, qui la vérifiera avant publication."
            : "Merci ! Votre contribution est enregistrée. Elle sera publiée quand d'autres personnes auront confirmé les mêmes informations.",
      );
      window.scrollTo({ top: 0 });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <div className="mention mention--ok" role="status">
        <p>{done}</p>
        <button type="button" className="lien" onClick={() => window.location.reload()}>
          Envoyer une autre contribution
        </button>
      </div>
    );

  const txt = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="champ">
      <span>{label}</span>
      <input name={k} value={s(k)} onChange={(e) => set(k, e.target.value)} {...props} />
    </label>
  );
  const num = (k: string, label: string) => txt(k, label, { inputMode: "numeric", pattern: "[0-9 ]*" });

  return (
    <form onSubmit={submit} className="formulaire-contribution" noValidate>
      <p className="discret">
        Lien valable jusqu&apos;au {new Date(expiresAt).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}. Les champs marqués * sont obligatoires.
      </p>
      <div className="pot-de-miel" aria-hidden>
        <label>
          Site web
          <input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <fieldset>
        <legend>Établissement</legend>
        {bound ? (
          <p>
            <b>{bound.name}</b> ({bound.departement})
          </p>
        ) : boundNew ? (
          <p>Nouvel établissement, pas encore sur KELASI.</p>
        ) : (
          <label className="champ">
            <span>Établissement concerné *</span>
            <select name="schoolId" value={schoolId} onChange={(e) => pick(e.target.value)} required>
              <option value="">Choisir…</option>
              <option value="new">École absente de la carte</option>
              {schools.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name} ({o.departement})
                </option>
              ))}
            </select>
          </label>
        )}
        {schoolId && (
          <div className="grille-champs">
            {txt("name", "Nom de l'établissement *", { required: true })}
            {full && txt("acronym", "Sigle")}
            {isNew && (
              <label className="champ">
                <span>Département *</span>
                <select name="departement" value={s("departement")} onChange={(e) => set("departement", e.target.value)} required>
                  <option value="">Choisir…</option>
                  {departements.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </label>
            )}
            {txt("address", "Adresse (rue, numéro, repère)")}
            {txt("quartier", "Quartier")}
            {full && departement === "Brazzaville" && (
              <label className="champ">
                <span>Arrondissement</span>
                <select name="arrondissement" value={s("arrondissement")} onChange={(e) => set("arrondissement", e.target.value)}>
                  <option value="">Je ne sais pas</option>
                  {Object.entries(ARRONDISSEMENTS_BRAZZAVILLE).map(([n, a]) => (
                    <option key={n} value={n}>
                      {n}. {a}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {txt("phones", "Téléphone de l'établissement", { inputMode: "tel", placeholder: "06 123 45 67" })}
            {full && txt("email", "E-mail de l'établissement", { type: "email" })}
            {full && txt("hours", "Horaires d'ouverture")}
            <label className="champ">
              <span>Statut déclaré</span>
              <select name="declaredStatus" value={s("declaredStatus")} onChange={(e) => set("declaredStatus", e.target.value)}>
                <option value="">Choisir…</option>
                {Object.entries(DECLARED_STATUSES).map(([k, l]) => (
                  <option key={k} value={k}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </fieldset>

      {schoolId && (
        <>
          <fieldset>
            <legend>Niveaux et séries</legend>
            <div className="puces">
              {NIVEAUX.map((n) => {
                const levels = (v.levels as string[]) ?? [];
                return (
                  <label key={n} className={levels.includes(n) ? "puce puce--active" : "puce"}>
                    <input type="checkbox" name="levels" value={n} checked={levels.includes(n)} onChange={() => set("levels", levels.includes(n) ? levels.filter((x) => x !== n) : [...levels, n])} />
                    {NIVEAU_LIBELLES[n]}
                  </label>
                );
              })}
            </div>
            <div className="grille-champs">
              {txt("series", "Séries du lycée (séparées par des virgules)", { placeholder: "F3, G2" })}
              {full && txt("lyceeLevels", "Lycée : niveaux")}
              {full && txt("collegeLevels", "Collège : niveaux")}
              {full && txt("collegeFilieres", "Collège : filières")}
            </div>
          </fieldset>

          {full && (
            <>
              <fieldset>
                <legend>Agrément</legend>
                <div className="grille-champs">
                  {txt("conventionnement", "Conventionnement")}
                  {txt("agrementDetail", "Type d'agrément (définitif, provisoire)")}
                  {txt("arreteNumber", "Numéro de l'arrêté")}
                  {txt("arreteDate", "Date de l'arrêté", { type: "date" })}
                  {type === "representative" && (
                    <label className="champ">
                      <span>Copie de l&apos;arrêté d&apos;agrément (PDF, 5 Mo au plus)</span>
                      <input type="file" name="agrement" accept="application/pdf" onChange={(e) => setPdf(e.target.files?.[0] ?? null)} />
                    </label>
                  )}
                </div>
              </fieldset>
              <fieldset>
                <legend>Effectifs 2025-2026</legend>
                <div className="grille-champs grille-champs--3">
                  {num("studentsTotal", "Élèves (total)")}
                  {num("studentsGirls", "dont filles")}
                  {num("teachersTotal", "Enseignants")}
                  {num("teachersWomen", "dont femmes")}
                  {num("adminTotal", "Personnel administratif")}
                  {num("adminWomen", "dont femmes")}
                  {num("capacity", "Capacité d'accueil (places)")}
                </div>
              </fieldset>
              <fieldset>
                <legend>Infrastructures (nombre)</legend>
                <div className="grille-champs grille-champs--3">
                  {infraTypes.map((t) => {
                    const infra = (v.infrastructure as Record<string, string>) ?? {};
                    return (
                      <label key={t} className="champ">
                        <span>{t}</span>
                        <input inputMode="numeric" value={infra[t] ?? ""} onChange={(e) => set("infrastructure", { ...infra, [t]: e.target.value })} />
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            </>
          )}

          <fieldset>
            <legend>Position{type === "field_agent" ? " *" : ""}</legend>
            <p className="discret">
              {type === "field_agent" ? "Placez-vous devant l'entrée de l'établissement, puis touchez le bouton." : "Si vous êtes devant l'établissement, utilisez votre position ; sinon touchez son emplacement sur la carte."}
            </p>
            <button type="button" className="bouton" onClick={gps} disabled={gpsBusy}>
              {gpsBusy ? "Recherche de la position…" : "Utiliser ma position"}
            </button>
            {point && (
              <p className="info">
                {method === "gps" ? `Position GPS relevée${accuracy ? ` (± ${Math.round(accuracy)} m)` : ""}.` : "Position choisie sur la carte."} {point.lat.toFixed(5)}, {point.lng.toFixed(5)}
              </p>
            )}
            <MapPickerClient
              value={point}
              onChange={(p) => {
                if (type === "field_agent") return; // GPS only
                setPoint(p);
                setMethod("map");
                setAccuracy(null);
              }}
              centre={departement && departement !== "Brazzaville" ? CENTRE_CONGO : CENTRE_BRAZZAVILLE}
              hauteur={300}
            />
          </fieldset>

          {type === "field_agent" && (
            <fieldset>
              <legend>Photos (4 au maximum)</legend>
              <input type="file" accept="image/*" capture="environment" multiple onChange={(e) => addPhotos(e.target.files)} disabled={photos.length >= MAX_PHOTOS} aria-label="Ajouter des photos" />
              <p className="discret">
                {photos.length} photo(s) · réduites automatiquement à 500 Ko chacune.{" "}
                {photos.length > 0 && (
                  <button type="button" className="lien" onClick={() => setPhotos([])}>
                    Retirer les photos
                  </button>
                )}
              </p>
            </fieldset>
          )}

          <fieldset>
            <legend>{type === "public" ? "Vos coordonnées (facultatif, jamais publiées)" : "Vos coordonnées (jamais publiées)"}</legend>
            <div className="grille-champs">
              {txt("contactName", type === "public" ? "Votre nom" : "Votre nom *", { autoComplete: "name" })}
              {type === "representative" && txt("contactFunction", "Votre fonction dans l'établissement *")}
              {txt("contactPhone", type === "public" ? "Votre téléphone" : "Votre téléphone *", { inputMode: "tel", autoComplete: "tel" })}
              {txt("contactEmail", "Votre e-mail (pour être informé de la décision)", { type: "email", autoComplete: "email" })}
            </div>
            <p className="discret">Ces informations servent uniquement au ministère pour vous recontacter. Elles ne sont jamais affichées sur le portail.</p>
          </fieldset>
        </>
      )}

      {err && (
        <p className="erreur" role="alert">
          {err}
        </p>
      )}
      <button type="submit" className="bouton" disabled={busy || !schoolId}>
        {busy ? "Envoi…" : "Envoyer ma contribution"}
      </button>
    </form>
  );
}
