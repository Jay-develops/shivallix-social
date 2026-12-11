"""Render one chunk of one reel.  blender -b -P cpstudio/blend/render.py -- <reel> <chunk> <nchunks> <mode>
mode: final (1080x1920, every frame) or preview (half size, every 2nd frame, few samples)."""
import importlib
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lib  # noqa: E402

reel, chunk, nchunks, mode = sys.argv[sys.argv.index("--") + 1:][:4]
chunk, nchunks = int(chunk), int(nchunks)
OUT = HERE.parent / "out" / reel
timing = json.loads((OUT / "timing.json").read_text())

bpy.ops.wm.read_factory_settings(use_empty=True)
preview = mode == "preview"
stills = mode == "stills"
FINAL_SCALE, FINAL_SAMPLES = 0.75, 12  # compose upscales to 1080x1920
lib.setup(scale=0.5 if preview or mode == "check" else (0.5 if stills else FINAL_SCALE),
          samples=8 if preview else (12 if stills else FINAL_SAMPLES), step=2 if preview else 1)
tl = lib.Timeline(timing)
scene_mod = importlib.import_module(reel)
scene_mod.build(tl)

total = tl.frames
sc = bpy.context.scene
sc.frame_start, sc.frame_end = 1, total
per = -(-total // nchunks)
a = 1 + chunk * per
b = min(total, a + per - 1)
step = 2 if preview else 1
frames = [f for f in range(a, b + 1) if (f - 1) % step == 0]
if stills:  # two frames per narration line (40% and 85% in), split across chunks
    pick = []
    for l in timing["lines"]:
        for t in (0.4, 0.85):
            pick.append(min(total, lib.fr(l["start"] + t * (l["end"] - l["start"]))))
    pick = sorted(set(pick))
    frames = pick[chunk::nchunks]
if mode == "check":  # build the scene and walk the timeline, no rendering
    for f in range(1, total + 1, 15):
        sc.frame_set(f)
    mk = lib.export_markers(list(range(1, total + 1, 30)))
    print(f"CHECK OK {reel}: {total} frames, {len(bpy.data.objects)} objects, markers {sorted(next(iter(mk.values())).keys())}")
    sys.exit(0)
fdir = OUT / "frames"
fdir.mkdir(parents=True, exist_ok=True)
(OUT / f"markers_{chunk:02d}.json").write_text(json.dumps(lib.export_markers(frames)))
print(f"{reel} chunk {chunk}/{nchunks}: frames {a}-{b} of {total}", flush=True)
for f in frames:
    sc.frame_set(f)
    sc.render.filepath = str(fdir / f"f_{f:05d}.png")
    bpy.ops.render.render(write_still=True)
    print("frame", f, flush=True)
