#!/usr/bin/env python3
"""Build topics/biggest-economies.json from World Bank GDP (current US$),
as mirrored at https://raw.githubusercontent.com/datasets/gdp/main/data/gdp.csv
Usage: python build_wb_gdp.py gdp.csv out.json"""
import csv, json, sys

ISO2 = {"USA": "us", "CHN": "cn", "JPN": "jp", "DEU": "de", "IND": "in", "GBR": "gb", "FRA": "fr",
        "ITA": "it", "BRA": "br", "CAN": "ca", "RUS": "ru", "KOR": "kr", "MEX": "mx", "AUS": "au",
        "ESP": "es", "IDN": "id", "NLD": "nl", "SAU": "sa", "TUR": "tr", "CHE": "ch", "ARG": "ar",
        "SWE": "se", "IRN": "ir", "POL": "pl", "BEL": "be", "VEN": "ve", "ZAF": "za", "NGA": "ng"}
NAME = {"United States": "United States", "United Kingdom": "UK", "Russian Federation": "Russia",
        "Korea, Rep.": "South Korea", "Iran, Islamic Rep.": "Iran", "Venezuela, RB": "Venezuela",
        "Turkiye": "Turkey"}
src, out = sys.argv[1], sys.argv[2]
Y0, Y1 = 1960, 2025
by = {}
for r in csv.DictReader(open(src)):
    if r["Country Code"] in ISO2 and Y0 <= int(r["Year"]) <= Y1:
        by.setdefault(r["Country Code"], {"name": NAME.get(r["Country Name"], r["Country Name"]), "v": {}})["v"][int(r["Year"])] = float(r["Value"])
keep = set()
for y in range(Y0, Y1 + 1):
    keep.update(sorted(by, key=lambda c: -by[c]["v"].get(y, 0))[:12])
entries = [{"name": by[c]["name"], "iso2": ISO2[c],
            "values": {str(y): round(v) for y, v in sorted(by[c]["v"].items())}} for c in sorted(keep)]
cfg = {
    "kicker": "GDP race · 1960 to 2025",
    "title": "The biggest economies",
    "subtitle": "GDP, current US$",
    "unit_prefix": "$",
    "unit_suffix": "",
    "source": "Source: World Bank, GDP in current US$ (NY.GDP.MKTP.CD). The Soviet Union is not in this data.",
    "hook": "In 1960 China's economy was the size of France's. Today it's almost 6 times bigger.",
    "closing": "China went from #5 to #2. Can it ever catch the US?",
    "years": list(range(Y0, Y1 + 1)),
    "top": 10,
    "seconds_per_year": 0.7,
    "intro_seconds": 2.8,
    "outro_seconds": 5.0,
    "auto_event_ranks": [2, 3],
    "events": {"2022": "2022: India passes the UK"},
    "auto_event_text": "{year}: {new} takes #{rank}",
    "entries": entries,
}
json.dump(cfg, open(out, "w"), indent=1, ensure_ascii=False)
print(len(entries), "countries")
