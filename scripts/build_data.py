"""Convert the Base_Donnees_Etablissements_Corrigee export into the KELASI dataset.

Usage: python3 -I build_data.py <sheet_export.json> <positions.csv> <out.json>
"""
import csv
import json
import re
import sys
import unicodedata

src, pos_path, out_path = sys.argv[1:4]
rows = json.load(open(src, encoding="utf-8"))["values"]
header = rows[1]
data_rows = [r + [""] * (len(header) - len(r)) for r in rows[2:] if r and r[0].strip()]

YEARS = ["2021-2022", "2022-2023", "2023-2024", "2024-2025", "2025-2026"]
EMPTY = {"", "n.a.", "n.d.", "à renseigner", "Non précisé dans la fiche"}

ARRONDISSEMENTS = {
    1: "Makélékélé", 2: "Bacongo", 3: "Poto-Poto", 4: "Moungali", 5: "Ouenzé",
    6: "Talangaï", 7: "Mfilou", 8: "Madibou", 9: "Djiri",
}


def strip_accents(s):
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def num(v):
    v = (v or "").strip()
    if v in EMPTY:
        return None
    v = v.replace(" ", "").replace("\xa0", "").replace(" ", "")
    try:
        return int(v)
    except ValueError:
        return None


def text(v):
    v = (v or "").strip()
    return None if v in EMPTY else v


def slugify(s):
    s = strip_accents(s).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s[:70].rstrip("-")


def arrondissement(addr):
    """Only when the address names it explicitly; never guessed from a street."""
    if not addr:
        return None
    a = strip_accents(addr).lower()
    m = re.search(r"arrondissement\s*0?(\d)", a)
    if m:
        return int(m.group(1))
    for n, name in ARRONDISSEMENTS.items():
        if strip_accents(name).lower() in a:
            return n
    return None


def sigle(name):
    m = re.search(r"\(([^)]+)\)\s*$", name)
    return m.group(1).strip() if m else None


def exams(row, offset):
    out = []
    for i, y in enumerate(YEARS):
        base = offset + i * 6
        out.append({
            "annee": y,
            "inscrits": num(row[base]),
            "inscritesF": num(row[base + 1]),
            "admis": num(row[base + 2]),
            "admisesF": num(row[base + 3]),
        })
    return out if any(e["inscrits"] for e in out) else []


positions = {}
try:
    with open(pos_path, encoding="utf-8") as f:
        for p in csv.DictReader(f):
            if p.get("lat") and p.get("lng"):
                positions[p["slug"]] = {
                    "lat": float(p["lat"]), "lng": float(p["lng"]),
                    "approx": p.get("approximative", "").strip().lower() in {"1", "oui", "true"},
                    "precision": (p.get("precision") or "").strip() or None,
                    "source": (p.get("source") or "").strip() or None,
                    "_arrondissement": int(p["arrondissement"]) if (p.get("arrondissement") or "").strip().isdigit() else None,
                }
except FileNotFoundError:
    pass

INFRA = header[25:38]
schools, seen = [], {}
for r in data_rows:
    name = r[0].strip()
    statut = r[1].strip()
    agr = (r[2] or "").strip()
    if statut == "Public":
        agrement = "public"
    elif agr in {"Définitif", "Provisoire"}:
        agrement = "agree"
    elif agr == "Candidat":
        agrement = "en_cours"
    elif agr == "Non agréé":
        agrement = "non_agree"
    else:
        agrement = "non_renseigne"

    cycles = r[7].strip()
    niveaux = []
    if "Lycée" in cycles:
        niveaux.append("LET")
    if "Collège" in cycles:
        niveaux.append("CET")

    addr = text(r[5])
    slug = slugify(name)
    if slug in seen:
        seen[slug] += 1
        slug = f"{slug}-{seen[slug]}"
    else:
        seen[slug] = 1

    series = [s.strip() for s in re.split(r",", r[9] or "") if s.strip() and s.strip() not in EMPTY]
    filieres_college = text(r[11])

    school = {
        "slug": slug,
        "nom": name,
        "sigle": sigle(name),
        "nature": "Public" if statut == "Public" else "Privé",
        "agrement": agrement,
        "agrementDetail": None if statut == "Public" else (agr or None),
        "conventionnement": text(r[3]),
        "departement": r[4].strip() or "Brazzaville",
        "arrondissement": arrondissement(addr),
        "adresse": addr,
        "telephones": [t.strip() for t in (r[6] or "").split("/") if t.strip()],
        "email": None,
        "niveaux": niveaux,
        "cycles": cycles,
        "lycee": {"niveaux": text(r[8]), "series": series} if "Lycée" in cycles else None,
        "college": {"niveaux": text(r[10]), "filieres": filieres_college} if "Collège" in cycles else None,
        "source": text(r[12]),
        "eleves": {"total": num(r[13]), "filles": num(r[14])},
        "enseignants": {"total": num(r[20]), "femmes": num(r[21])},
        "administratif": {"total": num(r[22]), "femmes": num(r[23])},
        "capacite": num(r[24]),
        "infrastructures": {k: num(r[25 + i]) for i, k in enumerate(INFRA)},
        "examens": {"BAC Technique": exams(r, 38), "BET": exams(r, 68)},
        "position": positions.get(slug),
    }
    if school["position"]:
        arr_pos = school["position"].pop("_arrondissement", None)
        if school["arrondissement"] is None and arr_pos:
            school["arrondissement"] = arr_pos
            school["arrondissementDeduit"] = True
    schools.append(school)

json.dump({"source": "Base_Donnees_Etablissements_Corrigee (Google Sheets)", "etablissements": schools},
          open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# Report
print(len(schools), "établissements")
for key in ["public", "agree", "en_cours", "non_renseigne", "non_agree"]:
    print(key, sum(s["agrement"] == key for s in schools))
print("avec arrondissement:", sum(s["arrondissement"] is not None for s in schools))
print("avec position:", sum(s["position"] is not None for s in schools))
print("avec effectifs:", sum(s["eleves"]["total"] is not None for s in schools))
print("avec examens BAC:", sum(bool(s["examens"]["BAC Technique"]) for s in schools))
bad = [s["nom"] for s in schools if s["eleves"]["filles"] and s["eleves"]["total"] and s["eleves"]["filles"] > s["eleves"]["total"]]
bad += [s["nom"] for s in schools if s["administratif"]["femmes"] and s["administratif"]["total"] and s["administratif"]["femmes"] > s["administratif"]["total"]]
print("incohérences:", bad)
