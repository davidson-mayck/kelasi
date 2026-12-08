"use client";

import { FIELD_LABELS } from "@/lib/consensus";
import { MODES, ON_CONSENSUS, RULE_FIELDS, VALIDATORS, type Rule } from "@/lib/links";

export default function RuleEditor({ value, onChange }: { value: Rule; onChange: (r: Rule) => void }) {
  const set = <K extends keyof Rule>(k: K, v: Rule[K]) => onChange({ ...value, [k]: v });
  const num = (k: "minMatches" | "threshold" | "positionToleranceM" | "numberTolerancePct", label: string, min: number, max: number, unit: string) => (
    <label className="champ">
      <span>
        {label} ({min} à {max} {unit})
      </span>
      <input type="number" min={min} max={max} value={value[k]} onChange={(e) => set(k, Number(e.target.value))} />
    </label>
  );
  return (
    <fieldset className="regle">
      <legend>Règle de validation</legend>
      <div className="grille-champs">
        <label className="champ">
          <span>Mode</span>
          <select value={value.mode} onChange={(e) => set("mode", e.target.value as Rule["mode"])}>
            {Object.entries(MODES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          <span>Qui valide</span>
          <select value={value.validators} onChange={(e) => set("validators", e.target.value as Rule["validators"])}>
            {Object.entries(VALIDATORS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        {value.mode === "consensus" && (
          <>
            {num("minMatches", "Contributions concordantes minimum", 2, 50, "")}
            {num("threshold", "Seuil d'accord", 50, 100, "%")}
            {num("positionToleranceM", "Tolérance de position", 10, 500, "m")}
            {num("numberTolerancePct", "Tolérance sur les nombres", 0, 50, "%")}
            <label className="champ">
              <span>Quand le consensus est atteint</span>
              <select value={value.onConsensus} onChange={(e) => set("onConsensus", e.target.value as Rule["onConsensus"])}>
                {Object.entries(ON_CONSENSUS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="champ pleine">
              <legend>Champs qui doivent concorder</legend>
              <div className="puces">
                {RULE_FIELDS.map((f) => (
                  <label key={f} className={value.requiredFields.includes(f) ? "puce puce--active" : "puce"}>
                    <input
                      type="checkbox"
                      checked={value.requiredFields.includes(f)}
                      onChange={() => set("requiredFields", value.requiredFields.includes(f) ? value.requiredFields.filter((x) => x !== f) : [...value.requiredFields, f])}
                    />
                    {FIELD_LABELS[f]}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        )}
      </div>
    </fieldset>
  );
}
