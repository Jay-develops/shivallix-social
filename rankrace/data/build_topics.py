#!/usr/bin/env python3
"""Build ranking-race topic files from free public data.

  python build_topics.py local <data_dir> <topics_dir>   # population, gdp per person, solar, oil, electricity
  python build_topics.py wb <topics_dir>                 # military spending, tourism (World Bank API)

Data used:
  datasets/population + datasets/gdp (World Bank mirrors on GitHub)
  owid/energy-data (Energy Institute + Ember via Our World in Data)
  api.worldbank.org indicators MS.MIL.XPND.CD (SIPRI) and ST.INT.ARVL (UN Tourism)
Every hook and closing line is checked against the data by check() below;
the build fails if a claim is no longer true.
"""
import csv, json, os, sys, urllib.request
import pycountry

ISO3 = {c.alpha_3: c for c in pycountry.countries}
SHORT = {"United States": "United States", "United Kingdom": "UK", "Russian Federation": "Russia",
         "Korea, Rep.": "South Korea", "Iran, Islamic Rep.": "Iran", "Turkiye": "Turkey",
         "Egypt, Arab Rep.": "Egypt", "Hong Kong SAR, China": "Hong Kong", "Viet Nam": "Vietnam",
         "Venezuela, RB": "Venezuela", "Czechia": "Czechia", "Slovak Republic": "Slovakia",
         "Macao SAR, China": "Macao", "Congo, Dem. Rep.": "DR Congo", "Korea, Dem. People's Rep.": "North Korea",
         "Lao PDR": "Laos", "Kyrgyz Republic": "Kyrgyzstan", "Yemen, Rep.": "Yemen",
         "United Arab Emirates": "UAE", "Bosnia and Herzegovina": "Bosnia", "Democratic Republic of Congo": "DR Congo"}


def iso2(code3):
    if code3 == "XKX":
        return "xk"
    c = ISO3.get(code3)
    return c.alpha_2.lower() if c else ""


def make(series, names, years, top_keep=12):
    """series: {code3: {year: value}} -> entries for everyone ever in the top `top_keep`."""
    keep = set()
    for y in years:
        keep.update(sorted(series, key=lambda c: -series[c].get(y, 0))[:top_keep])
    return [{"name": SHORT.get(names[c], names[c]), "iso2": iso2(c),
             "values": {str(y): round(v, 3) for y, v in sorted(series[c].items()) if y in years}}
            for c in sorted(keep)]


def ranked(cfg, year):
    return sorted(((e["values"].get(str(year), 0), e["name"]) for e in cfg["entries"]), reverse=True)


def check(cfg, claims):
    for text, ok in claims:
        if not ok:
            raise SystemExit(f"[{cfg['title']}] claim no longer true: {text}")


def base(**kw):
    d = {"top": 10, "intro_seconds": 2.8, "outro_seconds": 5.0, "unit_prefix": "", "unit_suffix": "",
         "auto_event_ranks": [], "events": {}}
    d.update(kw)
    return d


def wb_csv(path):
    out, names = {}, {}
    for r in csv.DictReader(open(path)):
        c = r["Country Code"]
        if c in ISO3 or c == "XKX":
            out.setdefault(c, {})[int(r["Year"])] = float(r["Value"])
            names[c] = r["Country Name"]
    return out, names


def owid(path, col, y0, y1):
    out, names = {}, {}
    for r in csv.DictReader(open(path)):
        c = r["iso_code"]
        if c in ISO3 and r.get(col) and y0 <= int(r["year"]) <= y1:
            out.setdefault(c, {})[int(r["year"])] = float(r[col])
            names[c] = r["country"]
    return out, names


def build_local(data, outdir):
    topics = {}
    # 1. population
    pop, pn = wb_csv(os.path.join(data, "population.csv"))
    years = list(range(1960, 2026))
    cfg = base(kicker="Population · 1960 to 2025", title="Most populated countries",
               subtitle="People", source="Source: World Bank, total population (SP.POP.TOTL), UN estimates.",
               hook="China was #1 for decades. Watch the last seconds.",
               closing="India is now #1. Which country will be #3 by 2050?",
               years=years, seconds_per_year=0.72, auto_event_ranks=[3, 4, 5],
               entries=make(pop, pn, years))
    r60, r25 = ranked(cfg, 1960), ranked(cfg, 2025)
    check(cfg, [("China #1 in 1960", r60[0][1] == "China"), ("India #1 in 2025", r25[0][1] == "India"),
                ("China #1 until at least 2015", all(ranked(cfg, y)[0][1] == "China" for y in range(1960, 2016)))])
    topics["most-populated"] = cfg

    # 2. GDP per person, countries with 5M+ people that year
    gdp, gn = wb_csv(os.path.join(data, "gdp.csv"))
    years = list(range(1970, 2026))
    pc = {}
    for c in gdp:
        for y, v in gdp[c].items():
            p = pop.get(c, {}).get(y)
            if p and p >= 5e6 and y in years:
                pc.setdefault(c, {})[y] = v / p
    cfg = base(kicker="Richest per person · 1970 to 2025", title="Richest countries per person",
               subtitle="GDP per person, US$", unit_prefix="$",
               source="Source: World Bank GDP (current US$) divided by World Bank population. Countries with 5M+ people.",
               hook="In 1970 the US was the richest big country per person. Now 4 countries beat it.",
               closing="Ireland went from outside the top 20 to #1. Did you see that coming?",
               years=years, seconds_per_year=0.85, auto_event_text="{year}: {new} takes #1",
               entries=make(pc, gn, years, 14))
    r70, r25 = ranked(cfg, 1970), ranked(cfg, 2025)
    us25 = [n for _, n in r25].index("United States") + 1
    ire70 = sorted(((v.get(1970, 0), c) for c, v in pc.items()), reverse=True)
    ire70_rank = [c for _, c in ire70].index("IRL") + 1
    check(cfg, [("US #1 in 1970", r70[0][1] == "United States"), ("US #5 in 2025", us25 == 5),
                ("Ireland #1 in 2025", r25[0][1] == "Ireland"), ("Ireland outside top 20 in 1970", ire70_rank > 20)])
    topics["richest-per-person"] = cfg

    energy = os.path.join(data, "owid-energy-data.csv")
    # 3. solar
    years = list(range(2005, 2026))
    s, sn = owid(energy, "solar_electricity", 2005, 2025)
    s = {c: {y: v * 1e9 for y, v in d.items()} for c, d in s.items()}   # TWh -> kWh
    cfg = base(kicker="Solar power · 2005 to 2025", title="Who makes the most solar power?",
               subtitle="Solar electricity per year", unit_suffix="Wh",
               source="Source: Ember and Energy Institute via Our World in Data, solar electricity generation.",
               hook="In 2010 China wasn't even in the top 5 for solar.",
               closing="Now China makes more solar power than the next 9 countries combined.",
               years=years, seconds_per_year=2.2, intro_seconds=2.8, entries=make(s, sn, years))
    # fmt() shows kWh*1e9 as e.g. 1.2T -> use unit "Wh" with value in kWh*1000? keep simple: store Wh
    for e in cfg["entries"]:
        e["values"] = {y: v * 1000 for y, v in e["values"].items()}
    r10, r25 = ranked(cfg, 2010), ranked(cfg, 2025)
    allc = sorted(((d.get(2025, 0), c) for c, d in s.items()), reverse=True)
    check(cfg, [("China not top 5 in 2010", "China" not in [n for _, n in r10[:5]]),
                ("China > next 9 combined 2025", allc[0][1] == "CHN" and allc[0][0] > sum(v for v, _ in allc[1:10]))])
    topics["solar-power"] = cfg

    # 4. oil
    years = list(range(1965, 2025))
    o, on = owid(energy, "oil_production", 1965, 2024)
    o = {c: {y: v * 1e12 for y, v in d.items()} for c, d in o.items()}   # TWh -> Wh
    cfg = base(kicker="Oil · 1965 to 2024", title="Who pumps the most oil?",
               subtitle="Oil production, energy per year", unit_suffix="Wh",
               source="Source: Energy Institute Statistical Review via Our World in Data. Russia before 1992 uses Russia's own figures.",
               hook="In 1965 the US pumped more oil than the next 3 countries combined.",
               closing="The US is #1 again, pumping more than ever. Did you expect that?",
               years=years, seconds_per_year=0.8, entries=make(o, on, years))
    r65, r24 = ranked(cfg, 1965), ranked(cfg, 2024)
    us = {y: dict((n, v) for v, n in ranked(cfg, y))["United States"] for y in years}
    check(cfg, [("US > next 3 in 1965", r65[0][1] == "United States" and r65[0][0] > sum(v for v, _ in r65[1:4])),
                ("US #1 in 2024", r24[0][1] == "United States"), ("US record in 2024", us[2024] == max(us.values()))])
    topics["oil-producers"] = cfg

    # 5. electricity
    years = list(range(1985, 2026))
    el, en = owid(energy, "electricity_generation", 1985, 2025)
    el = {c: {y: v * 1e12 for y, v in d.items()} for c, d in el.items()}
    cfg = base(kicker="Electricity · 1985 to 2025", title="Who makes the most electricity?",
               subtitle="Electricity generated per year", unit_suffix="Wh",
               source="Source: Ember and Energy Institute via Our World in Data, electricity generation.",
               hook="In 1985 the US made 6 times more electricity than China.",
               closing="Today China makes more than the US, India and Russia combined.",
               years=years, seconds_per_year=1.1, auto_event_ranks=[2, 3], entries=make(el, en, years))
    d85 = dict((n, v) for v, n in ranked(cfg, 1985))
    r25 = ranked(cfg, 2025)
    d25 = dict((n, v) for v, n in r25)
    check(cfg, [("US 6x China 1985", d85["United States"] / d85["China"] >= 6),
                ("China > US+India+Russia 2025", d25["China"] > d25["United States"] + d25["India"] + d25["Russia"])])
    topics["electricity"] = cfg
    return topics


def wb_api(indicator):
    url = f"https://api.worldbank.org/v2/country/all/indicator/{indicator}?format=json&per_page=20000&date=1960:2025"
    data = json.load(urllib.request.urlopen(url, timeout=120))[1]
    out, names = {}, {}
    for r in data:
        c = r["countryiso3code"]
        if r["value"] is not None and c in ISO3:
            out.setdefault(c, {})[int(r["date"])] = float(r["value"])
            names[c] = r["country"]["value"]
    return out, names


def build_wb(outdir):
    topics = {}
    m, mn = wb_api("MS.MIL.XPND.CD")
    y_last = max(y for d in m.values() for y in d)
    years = list(range(1990, y_last + 1))
    cfg = base(kicker=f"Military budgets · 1990 to {y_last}", title="Who spends the most on military?",
               subtitle="Military spending, current US$", unit_prefix="$",
               source="Source: SIPRI Military Expenditure Database via World Bank (MS.MIL.XPND.CD).",
               hook="HOOK", closing="CLOSING", years=years, seconds_per_year=1.4,
               auto_event_ranks=[2, 3], entries=make(m, mn, years))
    topics["military-spending"] = cfg
    t, tn = wb_api("ST.INT.ARVL")
    y_last = max(y for d in t.values() for y in d)
    years = list(range(1995, y_last + 1))
    cfg = base(kicker=f"Tourism · 1995 to {y_last}", title="Most visited countries",
               subtitle="International tourist arrivals", unit_suffix="",
               source="Source: UN Tourism via World Bank (ST.INT.ARVL).",
               hook="HOOK", closing="CLOSING", years=years, seconds_per_year=1.6,
               auto_event_ranks=[2], entries=make(t, tn, years))
    topics["most-visited"] = cfg
    return topics


if __name__ == "__main__":
    mode = sys.argv[1]
    topics = build_local(sys.argv[2], sys.argv[3]) if mode == "local" else build_wb(sys.argv[2])
    outdir = sys.argv[3] if mode == "local" else sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    for k, cfg in topics.items():
        json.dump(cfg, open(os.path.join(outdir, k + ".json"), "w"), indent=1, ensure_ascii=False)
        print(k, len(cfg["entries"]), "entries,", len(cfg["years"]), "years,",
              round(cfg["intro_seconds"] + cfg["seconds_per_year"] * (len(cfg["years"]) - 1) + cfg["outro_seconds"], 1), "s")
