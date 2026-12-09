"""
Builds data/foods.tsv.gz from the two official nutrition databases:

  USDA FoodData Central: SR Legacy (2018-04) and Foundation Foods
    https://fdc.nal.usda.gov/download-datasets/ (public domain)
  Israeli Ministry of Health nutrition database ("Tzameret")
    https://data.gov.il/dataset/nutrition-database (open license)

Usage: python3 scripts/build-foods.py <download-dir>
where <download-dir> holds the unzipped USDA folders (sr/, fnd/) and moh_foods.json
(the MoH foods table from data.gov.il's datastore_search API). Output columns,
per 100 g: source, source_id, name_en, name_he, kcal, protein, carbs, fat, fiber.
"""
import csv, glob, gzip, json, os, sys

src = sys.argv[1]
out = os.path.join(os.path.dirname(__file__), "..", "data", "foods.tsv.gz")
rows = []

def num(v):
    try:
        return round(float(v), 2)
    except (TypeError, ValueError):
        return None

def clean(s):
    return " ".join(str(s or "").replace("\t", " ").split())

# USDA nutrient ids: energy kcal 1008 (Foundation may only have Atwater 2048/2047),
# protein 1003, fat 1004, carbohydrate 1005, fiber 1079.
WANT = {"1008": "kcal", "2048": "kcal_atw_s", "2047": "kcal_atw_g", "1003": "protein", "1004": "fat", "1005": "carbs", "1079": "fiber"}

def usda(folder, list_file):
    d = glob.glob(os.path.join(src, folder, "*"))[0]
    ids = {r["fdc_id"] for r in csv.DictReader(open(os.path.join(d, list_file), encoding="utf-8"))}
    names = {r["fdc_id"]: r["description"] for r in csv.DictReader(open(os.path.join(d, "food.csv"), encoding="utf-8")) if r["fdc_id"] in ids}
    nut = {}
    for r in csv.DictReader(open(os.path.join(d, "food_nutrient.csv"), encoding="utf-8")):
        k = WANT.get(r["nutrient_id"])
        if k and r["fdc_id"] in names:
            nut.setdefault(r["fdc_id"], {})[k] = num(r["amount"])
    n = 0
    for fid, name in names.items():
        v = nut.get(fid, {})
        kcal = next((v[k] for k in ("kcal", "kcal_atw_s", "kcal_atw_g") if v.get(k) is not None), None)
        if kcal is None:
            continue
        rows.append(("usda", fid, clean(name), "", kcal, v.get("protein"), v.get("carbs"), v.get("fat"), v.get("fiber")))
        n += 1
    print(f"usda {folder}: {n}")

usda("sr", "sr_legacy_food.csv")
usda("fnd", "foundation_food.csv")

n = 0
for r in json.load(open(os.path.join(src, "moh_foods.json"), encoding="utf-8")):
    kcal = num(r.get("food_energy"))
    # "FFQ-" rows are food-questionnaire groups (e.g. "hummus or tahini salads"), not foods.
    if kcal is None or str(r.get("english_name", "")).startswith("FFQ"):
        continue
    rows.append(("moh", str(r["Code"]), clean(r.get("english_name")), clean(r.get("shmmitzrach")), kcal,
                 num(r.get("protein")), num(r.get("carbohydrates")), num(r.get("total_fat")), num(r.get("total_dietary_fiber"))))
    n += 1
print(f"moh: {n}")

rows.sort(key=lambda r: (r[0], r[1]))
with gzip.open(out, "wt", encoding="utf-8", compresslevel=9) as f:
    for r in rows:
        f.write("\t".join("" if v is None else str(v) for v in r) + "\n")
print(f"{len(rows)} foods -> {os.path.relpath(out)} ({os.path.getsize(out)//1024} KB)")
