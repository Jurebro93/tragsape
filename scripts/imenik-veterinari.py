"""Imenik veterinara iz službenog upisnika Ministarstva poljoprivrede, šumarstva i ribarstva.

Preuzima upisnike veterinarskih ambulanti, praksi, stanica, klinika i bolnica s data.gov.hr
(Otvorena dozvola), čisti ih i sprema u content/imenik/veterinari.json.

Upotreba:  python3 scripts/imenik-veterinari.py
Treba:     pip install openpyxl
"""

import json
import re
import tempfile
import unicodedata
import urllib.request
from datetime import date
from pathlib import Path

import openpyxl

DATASET = "https://data.gov.hr/ckan/dataset/d070dc1f-c29d-487e-92ea-baf53d15ab6e"
RESOURCES = {
    "praksa": "bd5d9de0-7e5d-4b3a-8899-b9f2cc581d09/download/02_2026_upisnik-veterinarskih-praksi.xlsx",
    "stanica": "f148db3a-d5b7-4085-8591-33f9842c5d78/download/03_2026_upisnik-veterinarskih-stanica.xlsx",
    "klinika": "40a2c767-33a2-4e27-8b65-f9f384c036cb/download/04_2026_upisnik-veterinarskih-klinika.xlsx",
    "bolnica": "9d9b23f3-f45b-4aa6-b89c-128f551878d5/download/05_2026_upisnik-veterinarskih-bolnica.xlsx",
    "ambulanta": "1d791361-20d6-4b04-b2fd-5747730edd63/download/06_2026_upisnik-veterinarskih-ambulanti.xlsx",
}
# Kad je isto mjesto upisano više puta, ostaje zapis s najvećom ulogom.
PRIORITY = {"bolnica": 0, "klinika": 1, "praksa": 2, "ambulanta": 3, "stanica": 4}

COUNTIES = [
    "Grad Zagreb", "Zagrebačka", "Krapinsko-zagorska", "Sisačko-moslavačka", "Karlovačka", "Varaždinska",
    "Koprivničko-križevačka", "Bjelovarsko-bilogorska", "Primorsko-goranska", "Ličko-senjska",
    "Virovitičko-podravska", "Požeško-slavonska", "Brodsko-posavska", "Zadarska", "Osječko-baranjska",
    "Šibensko-kninska", "Vukovarsko-srijemska", "Splitsko-dalmatinska", "Istarska", "Dubrovačko-neretvanska",
    "Međimurska",
]
KEEP_UPPER = {"d.o.o.", "j.d.o.o.", "d.d.", "VEF", "HR", "II", "III", "IV", "ZG"}


def slugify(text: str) -> str:
    text = text.replace("đ", "dj").replace("Đ", "dj")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def clean(value) -> str:
    return re.sub(r"\s+", " ", str(value)).strip() if value not in (None, "") else ""


def tidy_case(text: str) -> str:
    """Riječi napisane velikim slovima piše kao rečenicu; kratice i oblici tvrtke ostaju."""
    def word(w: str) -> str:
        if w in KEEP_UPPER or w.lower() in {"d.o.o.", "j.d.o.o.", "d.d.", "obrt"}:
            return w.lower() if w.lower() in {"d.o.o.", "j.d.o.o.", "d.d."} else w
        letters = [c for c in w if c.isalpha()]
        if letters and all(c.isupper() for c in letters):
            # Kratke riječi (ZA, I, VL.) su veznici i kratice, a duže su imena: „Vrbovec”, „Ambulanta”.
            return w.lower() if len(letters) <= 3 else w[0] + w[1:].lower()
        return w
    out = " ".join(word(w) for w in text.split(" "))
    # Prvo slovo nakon crtice u višedijelnim imenima (npr. „Pula - Pola”) ostaje veliko.
    out = re.sub(r"\s+,", ",", out)
    out = re.sub(r" (Na|Pri|Nad|Kod|Od|Do) ", lambda m: " " + m.group(1).lower() + " ", out)
    return out[:1].upper() + out[1:]


def county(value: str) -> str:
    key = slugify(value)
    for name in COUNTIES:
        if slugify(name) == key:
            return name
    raise SystemExit(f"Nepoznata županija: {value!r}")


def coordinate(value) -> float | None:
    text = clean(value).replace(",", ".")
    try:
        number = float(text)
    except ValueError:
        return None
    return round(number, 6)


def website(value: str) -> str:
    text = clean(value).split(" ")[0].rstrip(",;")
    if not text or "@" in text:
        return ""
    if not text.startswith(("http://", "https://")):
        text = "https://" + text
    return text.replace("http://", "https://", 1)


def read(kind: str, path: Path) -> tuple[list[dict], str]:
    rows = list(openpyxl.load_workbook(path, read_only=True, data_only=True).active.iter_rows(values_only=True))
    version = next((clean(c) for r in rows[:4] for c in r if c and "VERZIJA" in str(c)), "")
    head = next(i for i, r in enumerate(rows) if r and any(isinstance(c, str) and "Naziv" in c for c in r))
    names = [clean(c) for c in rows[head]]
    entries = []
    for row in rows[head + 1:]:
        record = dict(zip(names, row))
        name = clean(record.get("Naziv"))
        if not name or clean(record.get("Aktivna", "Da")) != "Da":
            continue
        street = " ".join(x for x in [clean(record.get("Ulica")), clean(record.get("Kućni Broj"))] if x)
        entries.append({
            "kind": kind,
            "practiceType": clean(record.get("Vrsta organizacije")) or None,
            "name": tidy_case(name.replace('"', "").replace("„", "").replace("”", "")),
            "oib": clean(record.get("OIB")),
            "street": tidy_case(street) if street else "",
            "postalCode": clean(record.get("Poštanski broj")),
            "city": tidy_case(clean(record.get("Grad"))),
            "county": county(clean(record.get("Županija"))),
            "phone": clean(record.get("Kontakt telefon")),
            "email": re.split(r"[\s;,]+", clean(record.get("Kontakt mail")).lower())[0],
            "website": website(record.get("Web adresa")),
            "lat": coordinate(record.get("Latitude")),
            "lng": coordinate(record.get("Longitude")),
        })
    match = re.search(r"(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})", version)
    return entries, (f"{match.group(3)}-{int(match.group(2)):02d}-{int(match.group(1)):02d}" if match else "")


LEGAL = re.compile(
    r"\b(drustvo s ogranicenom odgovornoscu|jednostavno drustvo|za veterinarsk\w*( zdravstven\w*)? djelatnost|"
    r"za proizvodnju|usluge i trgovinu|za trgovinu i usluge|uslu\w* trgovack\w* obrt|obrt za usluge|vl \w+ \w+|"
    r"d o o|j d o o|d d|dr vet med)\b"
)


def short_id(entry: dict) -> str:
    """Kratka, čitljiva adresa: naziv bez pravnog oblika, pa grad; najviše 60 znakova, reže se na riječi."""
    name = LEGAL.sub(" ", slugify(entry["name"]).replace("-", " "))
    words = [w for w in name.split() if w]
    slug = ""
    for word in words:
        if len(slug) + len(word) + 1 > 48:
            break
        slug = f"{slug}-{word}" if slug else word
    city = entry["citySlug"]
    return slug if slug.endswith(city) else f"{slug}-{city}"


def main() -> None:
    entries: list[dict] = []
    versions: dict[str, str] = {}
    with tempfile.TemporaryDirectory() as folder:
        for kind, resource in RESOURCES.items():
            path = Path(folder) / f"{kind}.xlsx"
            urllib.request.urlretrieve(f"{DATASET}/resource/{resource}", path)
            rows, version = read(kind, path)
            entries += rows
            versions[kind] = version

    best: dict[tuple, dict] = {}
    for entry in entries:
        key = (slugify(entry["street"]), entry["postalCode"], entry["oib"] or entry["name"])
        if key not in best or PRIORITY[entry["kind"]] < PRIORITY[best[key]["kind"]]:
            best[key] = entry

    result = []
    for entry in best.values():
        entry.pop("oib")
        entry["countySlug"] = slugify(entry["county"])
        entry["citySlug"] = slugify(entry["city"].split(" - ")[0])
        entry["id"] = short_id(entry)
        result.append(entry)
    result.sort(key=lambda e: (e["county"], e["city"], e["name"], e["street"]))
    seen: dict[str, int] = {}
    for entry in result:
        # Isti naziv na istoj adresi pod dva OIB-a: id dobiva redni broj, da ostane jedinstven.
        count = seen.get(entry["id"], 0) + 1
        seen[entry["id"]] = count
        if count > 1:
            entry["id"] = f"{entry['id']}-{count}"

    out = {
        "source": {
            "title": "Upisnici veterinarskih organizacija, Ministarstvo poljoprivrede, šumarstva i ribarstva",
            "url": DATASET,
            "license": "Otvorena dozvola (data.gov.hr)",
            "versions": versions,
            "fetchedOn": date.today().isoformat(),
        },
        "entries": result,
    }
    target = Path(__file__).resolve().parent.parent / "content" / "imenik" / "veterinari.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Spremljeno {len(result)} od {len(entries)} zapisa u {target}")


if __name__ == "__main__":
    main()
