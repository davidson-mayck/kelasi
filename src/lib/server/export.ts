import { strToU8, zipSync } from "fflate";
import { STATUTS } from "@/lib/config";
import type { AdminSchool } from "./schools";

/**
 * School exports (CSV and Excel). Contain only school data: never submitter details.
 */
const EXAM_SESSION = "2025-2026";

export function exportRows(list: AdminSchool[]): (string | number | null)[][] {
  const infraKeys = [...new Set(list.flatMap((s) => Object.keys(s.infrastructures)))];
  const header = [
    "Identifiant", "Nom", "Sigle", "Nature", "Statut", "Détail agrément", "Arrêté n°", "Date arrêté", "Conventionnement", "Département", "Arrondissement",
    "Arrondissement déduit", "Adresse", "Téléphones", "E-mail", "Horaires", "Capacité", "Niveaux", "Lycée : niveaux", "Lycée : séries", "Collège : niveaux",
    "Collège : filières", "Élèves", "Filles", "Enseignants", "Enseignantes", "Personnel administratif", "Personnel administratif (femmes)",
    ...infraKeys, `BAC ${EXAM_SESSION} inscrits`, `BAC ${EXAM_SESSION} admis`, `BET ${EXAM_SESSION} inscrits`, `BET ${EXAM_SESSION} admis`,
    "Latitude", "Longitude", "Position approximative", "Précision", "Source de la position", "État", "Source des données", "Fiche publique",
  ];
  const rows = list.map((s) => {
    const ex = (k: string) => s.examens[k]?.find((l) => l.annee === EXAM_SESSION);
    return [
      s.id, s.nom, s.sigle, s.nature, STATUTS[s.agrement].label, s.agrementDetail, s.arrete?.numero ?? null, s.arrete?.date ?? null, s.conventionnement, s.departement,
      s.arrondissement, s.arrondissementDeduit ? "oui" : "non", s.adresse, s.telephones.join(" / "), s.email, s.horaires ?? null, s.capacite, s.niveaux.join(", "),
      s.lycee?.niveaux ?? null, s.lycee?.series.join(", ") ?? null, s.college?.niveaux ?? null, s.college?.filieres ?? null, s.eleves.total, s.eleves.filles,
      s.enseignants.total, s.enseignants.femmes, s.administratif.total, s.administratif.femmes, ...infraKeys.map((k) => s.infrastructures[k] ?? null),
      ex("BAC Technique")?.inscrits ?? null, ex("BAC Technique")?.admis ?? null, ex("BET")?.inscrits ?? null, ex("BET")?.admis ?? null,
      s.position?.lat ?? null, s.position?.lng ?? null, s.position ? (s.position.approx ? "oui" : "non") : null, s.position?.precision ?? null, s.position?.source ?? null,
      { draft: "Brouillon", published: "Publié", archived: "Archivé" }[s.status], s.source, s.status === "published" ? `/etablissement/${s.slug}` : null,
    ];
  });
  return [header, ...rows];
}

/** RFC 4180 CSV with BOM (Excel opens UTF-8 correctly) and protection against formula injection. */
export function toCsv(rows: (string | number | null)[][]): string {
  const cell = (v: string | number | null) => {
    if (v == null) return "";
    let s = String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",;\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (i: number) => {
  let s = "";
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};

/** Minimal Office Open XML workbook (one sheet, inline strings, bold frozen header). */
export function toXlsx(rows: (string | number | null)[][], sheetName = "Établissements"): Uint8Array {
  const sheetRows = rows
    .map(
      (r, ri) =>
        `<row r="${ri + 1}">${r
          .map((v, ci) => {
            const ref = `${col(ci)}${ri + 1}`;
            const st = ri === 0 ? ' s="1"' : "";
            if (v == null) return "";
            if (typeof v === "number") return `<c r="${ref}"${st}><v>${v}</v></c>`;
            return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
          })
          .join("")}</row>`,
    )
    .join("");
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    ),
    "_rels/.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ),
    "xl/workbook.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${esc(sheetName.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ),
    "xl/_rels/workbook.xml.rels": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    ),
    "xl/styles.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>`,
    ),
    "xl/worksheets/sheet1.xml": strToU8(
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${sheetRows}</sheetData></worksheet>`,
    ),
  };
  return zipSync(files);
}
