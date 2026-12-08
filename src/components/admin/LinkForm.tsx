"use client";

import { useState } from "react";
import { defaultRule, LINK_TYPES, type LinkType, type Rule } from "@/lib/links";
import RuleEditor from "./RuleEditor";
import { api } from "./api";

/** Local "YYYY-MM-DDTHH:mm" (datetime-local) -> ISO with the browser's offset. */
export function localToIso(v: string): string {
  return new Date(v).toISOString();
}
export function isoToLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export default function LinkForm({ departements, schools }: { departements: string[]; schools: { id: string; name: string; departement: string }[] }) {
  const [type, setType] = useState<LinkType>("public");
  const [label, setLabel] = useState("");
  const [expires, setExpires] = useState(() => isoToLocal(new Date(Date.now() + 30 * 86_400_000)));
  const [deps, setDeps] = useState<string[]>([]);
  const [max, setMax] = useState("");
  const [school, setSchool] = useState<string>("new");
  const [rule, setRule] = useState<Rule>(defaultRule("public"));
  const [err, setErr] = useState<string | null>(null);

  return (
    <form
      className="panneau-admin"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr(null);
        if (!expires || new Date(expires).getTime() <= Date.now()) return setErr("La date d'expiration doit être dans le futur.");
        try {
          const r = await api<{ id: string }>("/api/admin/links", {
            type,
            label,
            expiresAt: localToIso(expires),
            departements: deps,
            maxSubmissions: max ? Number(max) : null,
            schoolId: type === "representative" && school !== "new" ? school : null,
            rule,
          });
          window.location.href = `/admin/liens/${r.id}`;
        } catch (ex) {
          setErr((ex as Error).message);
        }
      }}
    >
      <div className="grille-champs">
        <label className="champ">
          <span>Type de lien</span>
          <select
            name="type"
            value={type}
            onChange={(e) => {
              const t = e.target.value as LinkType;
              setType(t);
              setRule(defaultRule(t));
            }}
          >
            {Object.entries(LINK_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          <span>Libellé (visible des contributeurs)</span>
          <input name="label" required minLength={3} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Campagne Brazzaville décembre 2026" />
        </label>
        <label className="champ">
          <span>Expire le (date et heure)</span>
          <input name="expires" type="datetime-local" required value={expires} onChange={(e) => setExpires(e.target.value)} />
        </label>
        <label className="champ">
          <span>Nombre maximal de contributions (facultatif)</span>
          <input name="max" type="number" min={1} value={max} onChange={(e) => setMax(e.target.value)} />
        </label>
        {type === "representative" && (
          <label className="champ pleine">
            <span>Établissement concerné</span>
            <select name="school" value={school} onChange={(e) => setSchool(e.target.value)}>
              <option value="new">Nouvel établissement (pas encore sur KELASI)</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.departement})
                </option>
              ))}
            </select>
          </label>
        )}
        <fieldset className="champ pleine">
          <legend>Départements couverts (aucun coché = tous)</legend>
          <div className="puces">
            {departements.map((d) => (
              <label key={d} className={deps.includes(d) ? "puce puce--active" : "puce"}>
                <input type="checkbox" checked={deps.includes(d)} onChange={() => setDeps(deps.includes(d) ? deps.filter((x) => x !== d) : [...deps, d])} />
                {d}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <RuleEditor value={rule} onChange={setRule} />
      {err && (
        <p className="erreur" role="alert">
          {err}
        </p>
      )}
      <button className="bouton" type="submit">
        Créer le lien
      </button>
    </form>
  );
}
