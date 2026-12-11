"""Put a CuriosityPop reel together: rendered frames + logo, headline words, karaoke captions, circles/arrows,
voice, music and sound effects. Then check the result and write a report.

python cpstudio/compose.py <reel> <final|preview>
Reads cpstudio/out/<reel>/{frames/, markers_*.json, voice.wav, timing.json}; writes cpstudio/out/<reel>/final/.
"""
import json
import math
import re
import subprocess
import sys
import wave
from functools import lru_cache
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
import music as mus  # noqa: E402

HERE = Path(__file__).parent
W, H, FPS, SR = 1080, 1920, 30, 48000
NAVY = (27, 20, 70)
COLORS = {"yellow": (255, 210, 31), "white": (255, 255, 255), "red": (255, 59, 92), "green": (59, 240, 138)}
KEY = (255, 210, 31)
TEAL = (59, 240, 200)
ARROW = (255, 59, 92)

reel, mode = sys.argv[1], sys.argv[2]
OUT = HERE / "out" / reel
FIN = OUT / "final"
FIN.mkdir(parents=True, exist_ok=True)
script = json.loads((HERE / "scripts" / f"{reel}.json").read_text())
timing = json.loads((OUT / "timing.json").read_text())
lines = {l["id"]: l for l in script["lines"]}
tl = timing["lines"]
DUR = timing["dur"]
NF = int(math.ceil(DUR * FPS))

FONT_HEAD = str(HERE / "fonts" / "FredokaOne.ttf")
FONT_CAP = str(HERE / "fonts" / "Nunito.ttf")


@lru_cache(None)
def font(path, size, weight=None):
    f = ImageFont.truetype(path, size)
    try:
        axes = f.get_variation_axes()
    except Exception:
        axes = []
    if axes:
        vals = []
        for ax in axes:
            nm = ax.get("name", b"")
            nm = nm.decode() if isinstance(nm, bytes) else str(nm)
            if nm.lower().startswith("weight"):
                vals.append(min(ax["maximum"], max(ax["minimum"], weight or ax["maximum"])))
            else:
                vals.append(ax["default"])
        try:
            f.set_variation_by_axes(vals)
        except Exception as ex:
            print("font axes", path, ex)
    return f


def norm(w):
    return re.sub(r"[^a-z0-9]", "", w.lower())


# ------------------------------------------------------------------ text pieces (cached)
@lru_cache(None)
def headline_img(text, color):
    size = 150
    while size > 70:
        f = font(FONT_HEAD, size)
        bb = f.getbbox(text, stroke_width=14)
        if bb[2] - bb[0] <= 980:
            break
        size -= 6
    f = font(FONT_HEAD, size)
    bb = f.getbbox(text, stroke_width=14)
    w, h = bb[2] - bb[0] + 40, bb[3] - bb[1] + 50
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(sh).text((20 - bb[0], 30 - bb[1]), text, font=f, fill=(10, 6, 30, 170), stroke_width=14,
                            stroke_fill=(10, 6, 30, 170))
    sh = sh.filter(ImageFilter.GaussianBlur(4))
    im.alpha_composite(sh)
    ImageDraw.Draw(im).text((20 - bb[0], 20 - bb[1]), text, font=f, fill=COLORS[color], stroke_width=14,
                            stroke_fill=NAVY)
    return im


def cap_font():
    return font(FONT_CAP, 82, 900)


@lru_cache(None)
def word_img(word, yellow):
    f = cap_font()
    bb = f.getbbox(word, stroke_width=9)
    w, h = bb[2] - bb[0] + 24, bb[3] - bb[1] + 30
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    sh = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(sh).text((12 - bb[0], 18 - bb[1]), word, font=f, fill=(0, 0, 0, 160), stroke_width=9,
                            stroke_fill=(0, 0, 0, 160))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3)))
    ImageDraw.Draw(im).text((12 - bb[0], 12 - bb[1]), word, font=f, fill=KEY if yellow else (255, 255, 255),
                            stroke_width=9, stroke_fill=(12, 10, 24))
    return im


@lru_cache(None)
def label_img(text):
    f = font(FONT_HEAD, 64)
    bb = f.getbbox(text, stroke_width=9)
    im = Image.new("RGBA", (bb[2] - bb[0] + 20, bb[3] - bb[1] + 20), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((10 - bb[0], 10 - bb[1]), text, font=f, fill=(255, 255, 255), stroke_width=9,
                            stroke_fill=NAVY)
    return im


@lru_cache(None)
def logo_img():
    im = Image.new("RGBA", (360, 70), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((4, 8, 52, 56), 11, fill=(255, 205, 40), outline=(40, 22, 80), width=3)
    f = font(FONT_HEAD, 38)
    d.text((28, 32), "?", font=f, fill=(48, 24, 96), anchor="mm")
    f2 = font(FONT_CAP, 30, 900)
    d.text((66, 33), "Curiosity Pop", font=f2, fill=(255, 255, 255), anchor="lm", stroke_width=4,
           stroke_fill=(20, 14, 40))
    return im


# ------------------------------------------------------------------ caption chunks
def chunks():
    out = []
    for l in tl:
        kw = {norm(k) for k in lines[l["id"]]["kw"]}
        cur = []
        for w, a, b in l["words"]:
            cur.append((w, a, b, norm(w) in kw))
            text = " ".join(x[0] for x in cur)
            if len(cur) >= 3 or len(text) >= 18 or w[-1] in ".,?!:;":
                out.append(cur)
                cur = []
        if cur:
            out.append(cur)
    res = []
    for i, c in enumerate(out):
        start = c[0][1] - 0.04
        nxt = out[i + 1][0][1] - 0.04 if i + 1 < len(out) else c[-1][2] + 0.6
        end = min(nxt, c[-1][2] + 0.7)
        res.append({"words": c, "start": start, "end": end})
    return res


CH = chunks()


def chunk_layout(c):
    imgs = [word_img(w, y) for w, _, _, y in c["words"]]
    gap = 4
    total = sum(i.width for i in imgs) + gap * (len(imgs) - 1)
    scale = min(1.0, 1000 / total)
    x = W / 2 - total * scale / 2
    pos = []
    for im in imgs:
        pos.append(x)
        x += (im.width + gap) * scale
    return imgs, pos, scale


# ------------------------------------------------------------------ markers
MK = {}
for p in sorted(OUT.glob("markers_*.json")):
    for k, v in json.loads(p.read_text()).items():
        MK[int(k)] = v
MKF = sorted(MK)


def marker(name, f):
    if not MKF:
        return None
    import bisect
    j = bisect.bisect_left(MKF, f)
    cands = [k for k in (j - 1, j) if 0 <= k < len(MKF)]
    i = min(cands, key=lambda k: abs(MKF[k] - f))
    v = MK[MKF[i]].get(name)
    if not v or not v[2]:
        return None
    return v[0], v[1]


def ease_pop(t):
    """0..1 -> scale with a small overshoot"""
    if t >= 1:
        return 1.0
    return 1 + 0.25 * math.sin(math.pi * t) * (1 - t) - (1 - t) ** 3 * 0.9


def draw_arrow(d, tail, tip, color, width=14):
    d.line([tail, tip], fill=color, width=width)
    ang = math.atan2(tip[1] - tail[1], tip[0] - tail[0])
    L = 38
    p1 = (tip[0] - L * math.cos(ang - 0.5), tip[1] - L * math.sin(ang - 0.5))
    p2 = (tip[0] - L * math.cos(ang + 0.5), tip[1] - L * math.sin(ang + 0.5))
    d.polygon([tip, p1, p2], fill=color)


def overlay(img, f):
    t = (f - 1) / FPS
    d = ImageDraw.Draw(img)
    # annotations
    for l in tl:
        a0, a1 = l["start"] + 0.35, l["end"] + 0.3
        if not (a0 <= t <= a1):
            continue
        k = min(1.0, (t - a0) / 0.25)
        for ann in lines[l["id"]]["ann"]:
            kind, name = ann[0], ann[1]
            if kind == "gap":
                pa, pb = marker(name + "_a", f), marker(name + "_b", f)
                if pa and pb:
                    d.line([pa, pb], fill=KEY, width=10)
                    for p in (pa, pb):
                        d.ellipse((p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12), fill=KEY)
                    lab = label_img(ann[2])
                    cx, cy = (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2
                    img.alpha_composite(lab, (int(cx + 30), int(cy - lab.height / 2)))
                continue
            p = marker(name, f)
            if not p:
                continue
            if kind == "circle":
                r = 92 * ease_pop(k) * (1 + 0.04 * math.sin(t * 7))
                d.ellipse((p[0] - r, p[1] - r, p[0] + r, p[1] + r), outline=TEAL, width=11)
            elif kind == "arrow":
                dx = -1 if p[0] > W / 2 else 1
                dy = -1 if p[1] > 1050 else 1
                tail = (p[0] + dx * 230, p[1] + dy * 250)
                tip = (p[0] + dx * 70, p[1] + dy * 75)
                cur = (tail[0] + (tip[0] - tail[0]) * k, tail[1] + (tip[1] - tail[1]) * k)
                draw_arrow(d, tail, cur, ARROW)
                if len(ann) > 2:
                    lab = label_img(ann[2])
                    lx = int(tail[0] - lab.width / 2)
                    lx = max(20, min(W - lab.width - 20, lx))
                    ly = int(tail[1] + 10) if dy > 0 else int(tail[1] - lab.height - 10)
                    ly = max(560, min(1330 - lab.height, ly))
                    img.alpha_composite(lab, (lx, ly))
    # headline
    for i, l in enumerate(tl):
        a = l["start"] - 0.08
        b = tl[i + 1]["start"] - 0.08 if i + 1 < len(tl) else DUR
        if a <= t < b:
            ln = lines[l["id"]]
            hi = headline_img(ln["head"], ln["hc"])
            s = ease_pop((t - a) / 0.22)
            wob = math.radians(1.2 * math.sin(t * 2.2))
            im = hi.resize((max(1, int(hi.width * s)), max(1, int(hi.height * s))), Image.BICUBIC)
            if abs(wob) > 0.002:
                im = im.rotate(math.degrees(wob), resample=Image.BICUBIC, expand=True)
            img.alpha_composite(im, (int(W / 2 - im.width / 2), int(390 - im.height / 2)))
    # captions
    for c in CH:
        if c["start"] <= t < c["end"]:
            imgs, pos, sc = chunk_layout(c)
            for (w, ws, we, y), im, x in zip(c["words"], imgs, pos):
                if t < ws - 0.05:
                    continue
                k = min(1.0, (t - ws + 0.05) / 0.12)
                s = sc * (0.85 + 0.15 * k)
                imr = im if abs(s - 1) < 0.01 else im.resize((int(im.width * s), int(im.height * s)), Image.BICUBIC)
                img.alpha_composite(imr, (int(x + (im.width * sc - imr.width) / 2), int(1440 - imr.height / 2)))
    img.alpha_composite(logo_img(), (44, 222))
    return img


# ------------------------------------------------------------------ audio
def read_wav(p):
    with wave.open(str(p)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), "<i2").astype(np.float32) / 32767
        if w.getnchannels() == 2:
            x = x.reshape(-1, 2).mean(1)
        return x, w.getframerate()


def write_wav(p, x):
    x = np.clip(x, -1, 1)
    with wave.open(str(p), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())


def mix():
    v, sr = read_wav(OUT / "voice.wav")
    assert sr == SR, sr
    n = int(DUR * SR)
    v = np.pad(v, (0, max(0, n - len(v))))[:n]
    m = script.get("music", {})
    seed = sum(map(ord, reel))
    bed = mus.music(DUR, m.get("key", 62), m.get("bpm", 116), seed)[:n]
    bed = np.pad(bed, ((0, n - len(bed)), (0, 0)))
    # duck the music under the voice
    win = int(0.06 * SR)
    env = np.sqrt(np.convolve(v ** 2, np.ones(win) / win, "same"))
    env = np.convolve(env, np.ones(int(0.25 * SR)) / int(0.25 * SR), "same")
    duck = 1 - 0.5 * np.clip(env / 0.08, 0, 1)
    out = np.zeros((n, 2), np.float32)
    out += v[:, None] * 0.95
    out += bed * (0.2 * duck)[:, None]
    for l in tl:
        for name, off in lines[l["id"]]["sfx"]:
            x = mus.sfx(name)
            i = int((l["start"] + off) * SR)
            if i >= n:
                continue
            x = x[: n - i]
            g = {"alarm": 0.22, "whistle": 0.25, "hiss": 0.22, "flush": 0.3, "gurgle": 0.3}.get(name, 0.32)
            out[i:i + len(x)] += (x * g)[:, None]
    write_wav(OUT / "mix.wav", out / max(1.0, np.abs(out).max() / 0.97))
    return v


# ------------------------------------------------------------------ frames -> video
def frame_path(f):
    p = OUT / "frames" / f"f_{f:05d}.png"
    if p.exists():
        return p
    for k in range(1, 4):
        q = OUT / "frames" / f"f_{max(1, f - k):05d}.png"
        if q.exists():
            return q
    return None


def build_video(path, crf, preset):
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
           "-i", "-", "-i", str(OUT / "mix.wav"),
           "-af", "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000",
           "-c:v", "libx264", "-preset", preset, "-crf", str(crf), "-pix_fmt", "yuv420p", "-profile:v", "high",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-shortest", "-movflags", "+faststart",
           str(path)]
    pr = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    missing = 0
    last = None
    for f in range(1, NF + 1):
        p = frame_path(f)
        if p is None:
            missing += 1
            im = last.copy() if last is not None else Image.new("RGB", (W, H), (30, 30, 60))
        else:
            im = Image.open(p).convert("RGB")
            if im.size != (W, H):
                im = im.resize((W, H), Image.BILINEAR)
            last = im
        im = overlay(im.convert("RGBA"), f).convert("RGB")
        pr.stdin.write(im.tobytes())
        if f in key_frames():
            im.save(OUT / "keyframes" / f"k_{f:05d}.jpg", quality=85)
    pr.stdin.close()
    if pr.wait() != 0:
        sys.exit("ffmpeg failed")
    return missing


@lru_cache(None)
def key_frames():
    ks = set()
    for l in tl:
        ks.add(int((l["start"] + 0.9) * FPS) + 1)
        ks.add(int(((l["start"] + l["end"]) / 2 + 0.4) * FPS) + 1)
    return frozenset(k for k in ks if 1 <= k <= NF)


def cover(path):
    """first line's moment with a big headline, as the reel cover"""
    l = tl[0]
    f = int((l["start"] + 1.9) * FPS) + 1
    p = frame_path(min(NF, f)) or frame_path(1)
    im = Image.open(p).convert("RGB").resize((W, H), Image.LANCZOS).convert("RGBA")
    ln = lines[l["id"]]
    hi = headline_img(ln["head"], ln["hc"])
    s = 1.25
    hi = hi.resize((int(hi.width * s), int(hi.height * s)), Image.LANCZOS)
    if hi.width > 1040:
        r = 1040 / hi.width
        hi = hi.resize((int(hi.width * r), int(hi.height * r)), Image.LANCZOS)
    im.alpha_composite(hi, (int(W / 2 - hi.width / 2), 300))
    im.alpha_composite(logo_img(), (44, 222))
    im.convert("RGB").save(path, quality=92)


def srt(path):
    def ts(x):
        ms = int(round(x * 1000))
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
    out = []
    for i, c in enumerate(CH, 1):
        out.append(f"{i}\n{ts(c['start'])} --> {ts(c['end'])}\n{' '.join(w[0] for w in c['words'])}\n")
    path.write_text("\n".join(out))


# ------------------------------------------------------------------ checks
def probe(p):
    j = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(p)]))
    return j


def decode_audio(p, sr=16000):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(p), "-vn", "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"])
    return np.frombuffer(raw, "<i2").astype(np.float32) / 32767


def checks(video, voice48):
    rep = []
    j = probe(video)
    vs = [s for s in j["streams"] if s["codec_type"] == "video"][0]
    aus = [s for s in j["streams"] if s["codec_type"] == "audio"]
    rep.append(f"video: {vs['codec_name']} {vs['width']}x{vs['height']} {vs['r_frame_rate']} fps, {float(vs['duration']):.2f}s")
    if aus:
        a = aus[0]
        rep.append(f"audio: {a['codec_name']} {a['sample_rate']} Hz, {a['channels']} ch, {float(a['duration']):.2f}s")
    else:
        rep.append("audio: MISSING")
    loud = subprocess.run(["ffmpeg", "-v", "info", "-i", str(video), "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", loud)
    rep.append(f"loudness: {m[-1] if m else '?'} LUFS integrated")
    # sync: the voice inside the final mix lines up with the voice track (lag in ms)
    fin = decode_audio(video)
    vv = voice48[::3][: len(fin)]
    seg = slice(0, min(len(vv), 16000 * 12))
    a, b = fin[seg], vv[seg]
    best, lag = -1, 0
    for L in range(-800, 801, 4):
        if L >= 0:
            c = float(np.dot(a[L:], b[: len(b) - L]))
        else:
            c = float(np.dot(a[: len(a) + L], b[-L:]))
        if c > best:
            best, lag = c, L
    rep.append(f"voice sync: final audio vs voice track offset {lag / 16:.1f} ms")
    # voice present in each line window
    env = []
    for l in tl:
        s0, s1 = int(l["start"] * 16000), int(l["end"] * 16000)
        env.append(float(np.sqrt((fin[s0:s1] ** 2).mean())) if s1 > s0 else 0.0)
    quiet = [l["id"] for l, e in zip(tl, env) if e < 0.03]
    rep.append("sound in every line: " + ("yes" if not quiet else "QUIET in " + ", ".join(quiet)))
    gaps = [(tl[i]["start"] + tl[i - 1]["end"]) / 2 for i in range(1, len(tl))]
    mrms = [float(np.sqrt((fin[int((g - 0.05) * 16000):int((g + 0.05) * 16000)] ** 2).mean())) for g in gaps]
    rep.append(f"music under the pauses: median level {np.median(mrms):.3f} (0 would mean no music)" if mrms else "")
    return rep


def contact_sheet(path):
    ks = sorted((OUT / "keyframes").glob("k_*.jpg"))
    if not ks:
        return
    th = [Image.open(k).resize((216, 384)) for k in ks]
    cols = 6
    rows = -(-len(th) // cols)
    sheet = Image.new("RGB", (cols * 216, rows * 384), (0, 0, 0))
    for i, t in enumerate(th):
        sheet.paste(t, ((i % cols) * 216, (i // cols) * 384))
    sheet.save(path, quality=85)


def main():
    (OUT / "keyframes").mkdir(exist_ok=True)
    v = mix()
    vid = FIN / f"{reel}.mp4"
    missing = build_video(vid, 18 if mode == "final" else 26, "medium" if mode == "final" else "veryfast")
    cover(FIN / f"{reel}-cover.jpg")
    srt(FIN / f"{reel}-captions.srt")
    contact_sheet(FIN / f"{reel}-check.jpg")
    rep = [f"{reel} ({mode}) voice: {timing.get('engine')}", f"frames rendered: {len(list((OUT / 'frames').glob('f_*.png')))}, frames missing after fill: {missing}"]
    rep += checks(vid, v)
    (FIN / f"{reel}-report.txt").write_text("\n".join(r for r in rep if r) + "\n")
    print("\n".join(rep))
    meta = {"title": script["title"], "lines": [l["say"] for l in script["lines"]], "duration": DUR}
    (FIN / f"{reel}-script.json").write_text(json.dumps(meta, indent=1))


if __name__ == "__main__":
    main()
