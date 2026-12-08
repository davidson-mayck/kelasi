"use client";

import { useMemo, useState } from "react";
import { ARRONDISSEMENTS_BRAZZAVILLE, DEPARTEMENTS, NIVEAUX, NIVEAU_LIBELLES, STATUTS } from "@/lib/config";
import { EXAMS, EXAM_SESSIONS, schoolInputSchema } from "@/lib/school-input";
import type { Agrement } from "@/lib/types";
import { api } from "./api";

export type SchoolFormValues = {
  name: string;
  acronym: string;
  nature: "Public" | "Privé";
  agrement: Agrement;
  agrementDetail: string;
  arreteNumber: string;
  arreteDate: string;
  conventionnement: string;
  departement: string;
  arrondissement: string;
  address: string;
  phones: string;
  email: string;
  hours: string;
  capacity: string;
  levels: string[];
  lyceeLevels: string;
  lyceeSeries: string;
  collegeLevels: string;
  collegeFilieres: string;
  source: string;
  headcount: Record<string, string>;
  infrastructure: Record<string, string>;
  exams: Record<string, string>; // "BET|2024-2025|registered" -> value
};

const ONGLETS = ["Aperçu", "Performances", "Tarifs et frais", "Cycles et séries", "Agrément"] as const;
const HEAD = [
  ["studentsTotal", "Élèves (total)"],
  ["studentsGirls", "dont filles"],
  ["teachersTotal", "Enseignants (total)"],
  ["teachersWomen", "dont femmes"],
  ["adminTotal", "Personnel administratif (total)"],
  ["adminWomen", "dont femmes"],
] as const;
const EXAM_COLS = [
  ["registered", "Inscrits"],
  ["registeredGirls", "Inscrites"],
  ["passed", "Admis"],
  ["passedGirls", "Admises"],
] as const;

export function toPayload(v: SchoolFormValues) {
  const n = (s: string) => (s.trim() === "" ? null : s.replace(/[\s ]/g, ""));
  const exams = EXAMS.flatMap((exam) =>
    EXAM_SESSIONS.map((session) => {
      const g = (k: string) => n(v.exams[`${exam}|${session}|${k}`] ?? "");
      return { exam, session, registered: g("registered"), registeredGirls: g("registeredGirls"), passed: g("passed"), passedGirls: g("passedGirls") };
    }),
  ).filter((e) => e.registered != null || e.passed != null || e.registeredGirls != null || e.passedGirls != null);
  return {
    name: v.name,
    acronym: v.acronym,
    nature: v.nature,
    agrement: v.nature === "Public" ? "public" : v.agrement,
    agrementDetail: v.nature === "Public" ? "" : v.agrementDetail,
    arreteNumber: v.arreteNumber,
    arreteDate: v.arreteDate,
    conventionnement: v.conventionnement,
    departement: v.departement,
    arrondissement: v.arrondissement,
    address: v.address,
    phones: v.phones.split(/[\/;,]/).map((p) => p.trim()).filter(Boolean),
    email: v.email,
    hours: v.hours,
    capacity: n(v.capacity),
    levels: v.levels,
    lyceeLevels: v.lyceeLevels,
    lyceeSeries: v.lyceeSeries.split(",").map((s) => s.trim()).filter(Boolean),
    collegeLevels: v.collegeLevels,
    collegeFilieres: v.collegeFilieres,
    source: v.source,
    headcount: { schoolYear: "2025-2026", ...Object.fromEntries(HEAD.map(([k]) => [k, n(v.headcount[k] ?? "")])) },
    infrastructure: Object.fromEntries(Object.entries(v.infrastructure).map(([k, x]) => [k, n(x)])),
    exams,
  };
}

export default function SchoolForm({
  id,
  initial,
  departements,
  infraTypes,
  canAddInfra,
  published,
}: {
  id: string | null;
  initial: SchoolFormValues;
  departements: string[];
  infraTypes: string[];
  canAddInfra: boolean;
  published: boolean;
}) {
  const [v, setV] = useState(initial);
  const [onglet, setOnglet] = useState<(typeof ONGLETS)[number]>("Aperçu");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tente, setTente] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [types, setTypes] = useState(infraTypes);
  const [nouveauType, setNouveauType] = useState("");

  const set = <K extends keyof SchoolFormValues>(k: K, val: SchoolFormValues[K]) => {
    const next = { ...v, [k]: val };
    setV(next);
    if (tente) setErrors(valider(next));
  };

  function valider(x: SchoolFormValues): Record<string, string> {
    const r = schoolInputSchema.safeParse(toPayload(x));
    if (r.success) return {};
    const out: Record<string, string> = {};
    for (const i of r.error.issues) out[i.path.join(".")] ??= i.message;
    return out;
  }
  const nbErreurs = useMemo(() => Object.keys(errors).length, [errors]);

  async function enregistrer(publish: boolean) {
    setTente(true);
    setMessage(null);
    const e = valider(v);
    setErrors(e);
    if (Object.keys(e).length) {
      setMessage("Corrigez les champs signalés avant d'enregistrer.");
      return;
    }
    setEnvoi(true);
    try {
      const body = { school: toPayload(v), publish };
      const r = id ? await api<{ id: string }>(`/api/admin/schools/${id}`, body, "PUT") : await api<{ id: string }>("/api/admin/schools", body);
      if (!id) {
        window.location.href = `/admin/etablissements/${r.id}${publish ? "/position?nouveau=1" : ""}`;
        return;
      }
      setMessage(publish ? "Enregistré et publié. Le portail public est mis à jour." : "Enregistré.");
      window.location.reload();
    } catch (err) {
      setMessage((err as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  const E = ({ k }: { k: string }) => (errors[k] ? <span className="champ__erreur">{errors[k]}</span> : null);
  const txt = (k: keyof SchoolFormValues, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className={errors[k] ? "champ champ--erreur" : "champ"}>
      <span>{label}</span>
      <input value={v[k] as string} onChange={(e) => set(k, e.target.value as never)} aria-invalid={!!errors[k]} {...props} />
      <E k={k} />
    </label>
  );

  return (
    <form
      className="fiche-admin"
      onSubmit={(e) => {
        e.preventDefault();
        enregistrer(true);
      }}
      noValidate
    >
      <div className="onglets" role="tablist">
        {ONGLETS.map((o) => (
          <button key={o} type="button" role="tab" aria-selected={onglet === o} className={onglet === o ? "onglet onglet--actif" : "onglet"} onClick={() => setOnglet(o)}>
            {o}
          </button>
        ))}
      </div>

      <div className="panneau" hidden={onglet !== "Aperçu"}>
        <h2>Identification et contacts</h2>
        <div className="grille-champs">
          {txt("name", "Nom officiel *", { required: true })}
          {txt("acronym", "Sigle")}
          <label className="champ">
            <span>Nature *</span>
            <select value={v.nature} onChange={(e) => set("nature", e.target.value as "Public" | "Privé")}>
              <option>Public</option>
              <option>Privé</option>
            </select>
          </label>
          <label className={errors.departement ? "champ champ--erreur" : "champ"}>
            <span>Département *</span>
            <select value={v.departement} onChange={(e) => set("departement", e.target.value)}>
              <option value="">Choisir…</option>
              {departements.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <E k="departement" />
          </label>
          {v.departement === "Brazzaville" && (
            <label className="champ">
              <span>Arrondissement</span>
              <select value={v.arrondissement} onChange={(e) => set("arrondissement", e.target.value)}>
                <option value="">Non renseigné</option>
                {Object.entries(ARRONDISSEMENTS_BRAZZAVILLE).map(([n, a]) => (
                  <option key={n} value={n}>
                    {n}. {a}
                  </option>
                ))}
              </select>
            </label>
          )}
          {txt("address", "Adresse")}
          {txt("phones", "Téléphones (séparés par /)", { placeholder: "06 123 45 67 / 05 765 43 21", inputMode: "tel" })}
          {errors["phones.0"] && <span className="champ__erreur">{errors["phones.0"]}</span>}
          {txt("email", "E-mail", { type: "email" })}
          {txt("hours", "Horaires d'ouverture", { placeholder: "Lundi à vendredi, 7 h 30 – 17 h" })}
          {txt("capacity", "Capacité d'accueil (places)", { inputMode: "numeric" })}
          {v.nature === "Privé" && txt("conventionnement", "Conventionnement")}
          {txt("source", "Source des données")}
        </div>
        <h2>Effectifs 2025-2026</h2>
        <div className="grille-champs grille-champs--3">
          {HEAD.map(([k, label]) => (
            <label key={k} className={errors[`headcount.${k}`] ? "champ champ--erreur" : "champ"}>
              <span>{label}</span>
              <input inputMode="numeric" value={v.headcount[k] ?? ""} onChange={(e) => set("headcount", { ...v.headcount, [k]: e.target.value })} />
              <E k={`headcount.${k}`} />
            </label>
          ))}
        </div>
        <h2>Infrastructures</h2>
        <div className="grille-champs grille-champs--3">
          {types.map((t) => (
            <label key={t} className="champ">
              <span>{t}</span>
              <input inputMode="numeric" value={v.infrastructure[t] ?? ""} onChange={(e) => set("infrastructure", { ...v.infrastructure, [t]: e.target.value })} />
            </label>
          ))}
        </div>
        {canAddInfra && (
          <div className="ligne-ajout">
            <input placeholder="Nouveau type d'infrastructure" value={nouveauType} onChange={(e) => setNouveauType(e.target.value)} aria-label="Nouveau type d'infrastructure" />
            <button
              type="button"
              className="bouton bouton--secondaire"
              onClick={() => {
                const t = nouveauType.trim();
                if (t && !types.includes(t)) setTypes([...types, t]);
                setNouveauType("");
              }}
            >
              Ajouter le type
            </button>
          </div>
        )}
      </div>

      <div className="panneau" hidden={onglet !== "Performances"}>
        {EXAMS.map((exam) => (
          <section key={exam}>
            <h2>{exam === "BET" ? "Brevet d'études techniques (BET)" : "Baccalauréat technique"}</h2>
            <div className="tableau-defile">
              <table className="tableau tableau--saisie">
                <thead>
                  <tr>
                    <th>Session</th>
                    {EXAM_COLS.map(([, l]) => (
                      <th key={l}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {EXAM_SESSIONS.map((session) => {
                    const idx = toPayload(v).exams.findIndex((e) => e.exam === exam && e.session === session);
                    return (
                      <tr key={session}>
                        <th>{session}</th>
                        {EXAM_COLS.map(([k, l]) => {
                          const key = `${exam}|${session}|${k}`;
                          const err = idx >= 0 ? errors[`exams.${idx}.${k}`] : undefined;
                          return (
                            <td key={k}>
                              <input
                                inputMode="numeric"
                                aria-label={`${exam} ${session} ${l}`}
                                aria-invalid={!!err}
                                title={err}
                                className={err ? "invalide" : ""}
                                value={v.exams[key] ?? ""}
                                onChange={(e) => set("exams", { ...v.exams, [key]: e.target.value })}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
        {Object.keys(errors).some((k) => k.startsWith("exams.")) && <p className="erreur">Résultats : {Object.entries(errors).find(([k]) => k.startsWith("exams."))![1]}</p>}
      </div>

      <div className="panneau" hidden={onglet !== "Tarifs et frais"}>
        {v.nature === "Public" ? (
          <p className="mention mention--ok">Gratuit : École Publique</p>
        ) : (
          <p className="mention">
            La grille tarifaire (inscription, écolage, examens, cantine, fournitures) sera saisie ici quand son format aura été arrêté avec les ministères. La fiche publique
            indique pour l&apos;instant qu&apos;elle n&apos;a pas été communiquée.
          </p>
        )}
      </div>

      <div className="panneau" hidden={onglet !== "Cycles et séries"}>
        <fieldset className="champ">
          <legend>Niveaux d&apos;enseignement</legend>
          <div className="puces">
            {NIVEAUX.map((n) => (
              <label key={n} className={v.levels.includes(n) ? "puce puce--active" : "puce"}>
                <input type="checkbox" checked={v.levels.includes(n)} onChange={() => set("levels", v.levels.includes(n) ? v.levels.filter((x) => x !== n) : [...v.levels, n])} />
                {NIVEAU_LIBELLES[n]}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="grille-champs">
          {txt("lyceeLevels", "Lycée : niveaux", { placeholder: "Seconde, Première, Terminale" })}
          {txt("lyceeSeries", "Lycée : séries (séparées par des virgules)", { placeholder: "F3, G2, G3" })}
          {txt("collegeLevels", "Collège : niveaux", { placeholder: "1re à 4e année" })}
          {txt("collegeFilieres", "Collège : filières")}
        </div>
      </div>

      <div className="panneau" hidden={onglet !== "Agrément"}>
        {v.nature === "Public" ? (
          <p className="mention mention--ok">École Publique : pas d&apos;agrément.</p>
        ) : (
          <div className="grille-champs">
            <label className="champ">
              <span>Statut d&apos;agrément</span>
              <select value={v.agrement} onChange={(e) => set("agrement", e.target.value as Agrement)}>
                {(Object.keys(STATUTS) as Agrement[])
                  .filter((s) => s !== "public")
                  .map((s) => (
                    <option key={s} value={s}>
                      {STATUTS[s].label}
                    </option>
                  ))}
              </select>
            </label>
            {v.agrement === "agree" && (
              <label className="champ">
                <span>Type d&apos;agrément</span>
                <select value={v.agrementDetail} onChange={(e) => set("agrementDetail", e.target.value)}>
                  <option value="">Non précisé</option>
                  <option>Définitif</option>
                  <option>Provisoire</option>
                </select>
              </label>
            )}
            {txt("arreteNumber", "Numéro de l'arrêté")}
            {txt("arreteDate", "Date de l'arrêté", { type: "date" })}
          </div>
        )}
      </div>

      {message && (
        <p className={nbErreurs ? "erreur" : "info"} role="status">
          {message}
        </p>
      )}
      <div className="barre-actions">
        <button type="submit" className="bouton" disabled={envoi}>
          Enregistrer et publier
        </button>
        {!published && (
          <button type="button" className="bouton bouton--secondaire" disabled={envoi} onClick={() => enregistrer(false)}>
            Enregistrer en brouillon
          </button>
        )}
      </div>
    </form>
  );
}
