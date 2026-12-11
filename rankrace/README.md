# The World to Scale: ranking race videos

Vertical (1080x1920, 30 fps) animated top-10 ranking videos for The World to Scale.
One JSON file per topic in `topics/`; the workflow `.github/workflows/rankrace.yml`
renders any topic file that changes and attaches the MP4 to a GitHub Release.
Nothing here posts anywhere.

## Topic file
- `kicker`, `title`, `subtitle`: on-screen text
- `hook`: card shown for the first ~2.5 s; `closing`: card at the end
- `source`: source line (always cite the dataset)
- `unit_suffix`: e.g. `" t"`; values are raw numbers, shown as K/M/B
- `years`, `top`, `seconds_per_year`, `intro_seconds`, `outro_seconds`
- `events`: optional `{"year": "text"}` callouts; leader changes are added automatically
- `entries`: `[{"name", "iso2", "values": {"1990": 123, ...}}]`

## Local run
```
pip install pillow numpy   # plus ffmpeg and the Inter font
python rankrace/rankrace.py rankrace/topics/co2-emissions.json out.mp4 --flags flags
python rankrace/rankrace.py rankrace/topics/co2-emissions.json still.png --still 2006
```

`data/build_owid_co2.py` rebuilds the CO2 topic from Our World in Data's CSV.
