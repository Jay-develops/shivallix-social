#!/usr/bin/env python3
"""Build topics/co2-emissions.json from Our World in Data's CO2 dataset
(Global Carbon Budget). Usage: python build_owid_co2.py owid-co2-data.csv out.json
Source CSV: https://raw.githubusercontent.com/owid/co2-data/master/owid-co2-data.csv
"""
import csv, json, sys

ISO2 = {"USA": "us", "CHN": "cn", "RUS": "ru", "JPN": "jp", "DEU": "de", "UKR": "ua", "GBR": "gb",
        "IND": "in", "CAN": "ca", "ITA": "it", "FRA": "fr", "POL": "pl", "KOR": "kr", "IRN": "ir",
        "MEX": "mx", "SAU": "sa", "IDN": "id", "BRA": "br", "ZAF": "za", "AUS": "au", "TUR": "tr",
        "KAZ": "kz", "ESP": "es", "THA": "th", "VNM": "vn", "EGY": "eg", "TWN": "tw"}
SHORT = {"United States": "United States", "United Kingdom": "UK"}

src, out = sys.argv[1], sys.argv[2]
Y0, Y1, TOP = 1990, 2024, 10
rows = [r for r in csv.DictReader(open(src)) if r["iso_code"] in ISO2 and r["co2"]]
by = {}
for r in rows:
    y = int(r["year"])
    if Y0 <= y <= Y1:
        by.setdefault(r["country"], {"iso": r["iso_code"], "v": {}})["v"][y] = float(r["co2"]) * 1e6
# keep every country that is ever in the top 12
keep = set()
for y in range(Y0, Y1 + 1):
    ranked = sorted(by, key=lambda c: -by[c]["v"].get(y, 0))[:12]
    keep.update(ranked)
entries = [{"name": SHORT.get(c, c), "iso2": ISO2[by[c]["iso"]],
            "values": {str(y): round(v) for y, v in sorted(by[c]["v"].items())}} for c in sorted(keep)]
cfg = {
    "kicker": "Carbon emissions",
    "title": "Who emits the most CO₂?",
    "subtitle": "Tonnes per year",
    "unit_suffix": " t",
    "source": "Source: Global Carbon Budget 2025 via Our World in Data. Fossil fuels and industry, excludes land use.",
    "note": "Bars rescale to the #1 country each year",
    "hook": "In 1990 the US emitted twice as much as China. Then this happened.",
    "closing": "Today China emits more than the US, India and Russia combined.",
    "years": list(range(Y0, Y1 + 1)),
    "top": TOP,
    "seconds_per_year": 0.55,
    "intro_seconds": 2.4,
    "outro_seconds": 4.5,
    "entries": entries,
}
json.dump(cfg, open(out, "w"), indent=1, ensure_ascii=False)
print(len(entries), "countries")
