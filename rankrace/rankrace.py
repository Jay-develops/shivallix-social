#!/usr/bin/env python3
"""The World to Scale - ranking race video renderer.

Usage:
  python rankrace.py topics/<topic>.json out.mp4 [--flags flags_dir] [--preview]

A topic file holds the title, wording, source line, the years and one
value per country per year. The renderer draws every frame with Pillow
and pipes them into ffmpeg (1080x1920, 30 fps, H.264 + AAC).
"""
import json, math, os, subprocess, sys, wave, argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
HERE = os.path.dirname(os.path.abspath(__file__))

# ---- The World to Scale palette -------------------------------------------
BG_TOP = (9, 14, 30)
BG_BOT = (4, 6, 14)
INK = (240, 244, 252)
MUTED = (132, 146, 178)
DIM = (70, 82, 112)
ACCENT = (64, 224, 208)        # teal - kicker, timeline, leader
ACCENT2 = (120, 170, 255)      # leader gradient end
BAR = (52, 74, 128)            # everyone else
BAR_EDGE = (78, 104, 168)
EVENT = (255, 206, 92)


def font(name, size):
    for d in (os.path.join(HERE, "fonts"), "/usr/share/fonts/opentype/inter"):
        p = os.path.join(d, name)
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    raise SystemExit(f"font {name} not found")


F_BRAND = font("Inter-Bold.otf", 30)
F_KICK = font("Inter-Bold.otf", 30)
F_TITLE = font("InterDisplay-Black.otf", 78)
F_SUB = font("Inter-Medium.otf", 36)
F_YEAR = font("InterDisplay-Black.otf", 132)
F_TICK = font("Inter-Medium.otf", 28)
F_RANK = font("InterDisplay-Bold.otf", 34)
F_NAME = font("Inter-Bold.otf", 38)
F_VAL = font("InterDisplay-Bold.otf", 38)
F_NOTE = font("Inter-SemiBold.otf", 30)
F_SRC = font("Inter-Regular.otf", 26)
F_EVENT = font("Inter-Bold.otf", 40)
F_HOOK = font("InterDisplay-Black.otf", 64)


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def fmt(v, unit):
    a = abs(v)
    if a >= 1e9:
        s = f"{v/1e9:.1f}B"
    elif a >= 1e6:
        s = f"{v/1e6:.0f}M" if a >= 1e7 else f"{v/1e6:.1f}M"
    elif a >= 1e3:
        s = f"{v/1e3:.0f}K" if a >= 1e4 else f"{v/1e3:.1f}K"
    else:
        s = f"{v:.0f}"
    return s + unit


def gradient_bg():
    a = np.linspace(0, 1, H)[:, None, None]
    top = np.array(BG_TOP)[None, None, :]
    bot = np.array(BG_BOT)[None, None, :]
    arr = (top * (1 - a) + bot * a).repeat(W, axis=1)
    img = Image.fromarray(arr.astype(np.uint8), "RGB")
    # soft glow behind the year
    glow = Image.new("L", (W, H), 0)
    ImageDraw.Draw(glow).ellipse((240, 360, 840, 640), fill=70)
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    tint = Image.new("RGB", (W, H), (20, 70, 90))
    img = Image.composite(tint, img, glow)
    return img


def bar_gradient(w, h):
    w = max(1, int(w))
    x = np.linspace(0, 1, w)[None, :, None]
    c = np.array(ACCENT)[None, None, :] * (1 - x) + np.array(ACCENT2)[None, None, :] * x
    return Image.fromarray(c.repeat(h, axis=0).astype(np.uint8), "RGB")


def rounded_mask(w, h, r):
    m = Image.new("L", (max(1, int(w)), h), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, max(1, int(w)) - 1, h - 1), r, fill=255)
    return m


def load_flags(entries, flag_dir, size=(54, 36)):
    flags = {}
    for e in entries:
        iso = e.get("iso2", "").lower()
        img = None
        if flag_dir and iso:
            p = os.path.join(flag_dir, iso + ".png")
            if os.path.exists(p):
                img = Image.open(p).convert("RGBA")
                img.thumbnail((size[0] * 2, size[1] * 2))
                img = img.resize(size, Image.LANCZOS)
        if img is None:  # neutral placeholder chip
            img = Image.new("RGBA", size, (90, 104, 140, 255))
        m = rounded_mask(size[0], size[1], 6)
        out = Image.new("RGBA", size, (0, 0, 0, 0))
        out.paste(img, (0, 0), m)
        flags[e["name"]] = out
    return flags


def make_audio(path, total, year_times, events_t):
    sr = 44100
    n = int(total * sr)
    t = np.arange(n) / sr
    # quiet pad: A minor-ish chord, slow swell
    pad = sum(np.sin(2 * np.pi * f * t) * a for f, a in ((110, .5), (164.8, .3), (220, .25), (261.6, .18)))
    lfo = 0.75 + 0.25 * np.sin(2 * np.pi * 0.08 * t)
    env = np.minimum(1, t / 2.0) * np.minimum(1, (total - t) / 1.5)
    out = pad * lfo * env * 0.07
    # soft tick on every new year
    tick_len = int(0.05 * sr)
    tt = np.arange(tick_len) / sr
    tick = np.sin(2 * np.pi * 1800 * tt) * np.exp(-tt * 90) * 0.18
    for yt in year_times:
        i = int(yt * sr)
        if i + tick_len < n:
            out[i:i + tick_len] += tick
    # low hit when the leader changes
    hl = int(0.6 * sr)
    th = np.arange(hl) / sr
    hit = np.sin(2 * np.pi * 55 * th * (1 + 0.5 * np.exp(-th * 8))) * np.exp(-th * 5) * 0.45
    for et in events_t:
        i = int(et * sr)
        if i + hl < n:
            out[i:i + hl] += hit
    out = np.clip(out, -1, 1)
    pcm = (out * 32767).astype(np.int16)
    st = np.stack([pcm, pcm], axis=1)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(st.tobytes())


def text_w(d, s, f):
    return d.textlength(s, font=f)


def wrap(d, s, f, maxw):
    words, lines, cur = s.split(), [], ""
    for w_ in words:
        nxt = (cur + " " + w_).strip()
        if text_w(d, nxt, f) <= maxw:
            cur = nxt
        else:
            lines.append(cur)
            cur = w_
    if cur:
        lines.append(cur)
    return lines


def render(cfg, out_path, flag_dir=None, preview=False):
    years = cfg["years"]
    y0, y1 = years[0], years[-1]
    N = cfg.get("top", 10)
    unit = cfg.get("unit_suffix", "")
    per_year = cfg.get("seconds_per_year", 0.55)
    intro = cfg.get("intro_seconds", 2.2)
    outro = cfg.get("outro_seconds", 4.0)
    entries = cfg["entries"]
    names = [e["name"] for e in entries]
    vals = np.array([[e["values"].get(str(y), np.nan) for y in years] for e in entries], float)
    # fill gaps by interpolation, leading/trailing gaps as 0
    for i in range(len(entries)):
        row = vals[i]
        ok = ~np.isnan(row)
        if ok.sum() == 0:
            row[:] = 0
        else:
            row[:] = np.interp(np.arange(len(row)), np.where(ok)[0], row[ok], left=0, right=row[ok][-1])
    flags = load_flags(entries, flag_dir)

    run = per_year * (len(years) - 1)
    total = intro + run + outro
    frames = int(total * FPS)
    if preview:
        frames = min(frames, FPS * 4)

    # events (leader changes, plus any from the topic file)
    events = {}
    lead_prev = None
    for k, y in enumerate(years):
        lead = names[int(np.argmax(vals[:, k]))]
        if lead_prev and lead != lead_prev:
            events[y] = cfg.get("leader_change_text", "{year}: {new} passes {old}").format(
                year=y, new=lead, old=lead_prev)
        lead_prev = lead
    for y, txt in cfg.get("events", {}).items():
        events[int(y)] = txt
    event_times = [intro + (y - y0) * per_year for y in events]

    bg = gradient_bg()
    d0 = ImageDraw.Draw(bg)
    # ---- static header -------------------------------------------------------
    # brand: small scale-ruler mark + wordmark
    bx, by = 60, 120
    d0.rounded_rectangle((bx, by + 6, bx + 44, by + 30), 5, outline=ACCENT, width=3)
    for i in range(1, 4):
        d0.line((bx + i * 11, by + 6, bx + i * 11, by + 16), fill=ACCENT, width=3)
    d0.text((bx + 60, by), "THE WORLD TO SCALE", font=F_BRAND, fill=INK)
    kick = cfg["kicker"].upper()
    x = 60
    for ch in kick:  # letter-spaced kicker
        d0.text((x, 196), ch, font=F_KICK, fill=ACCENT)
        x += text_w(d0, ch, F_KICK) + 6
    ty = 238
    for line in wrap(d0, cfg["title"], F_TITLE, W - 120):
        d0.text((60, ty), line, font=F_TITLE, fill=INK)
        ty += 84
    title_bottom = ty

    # layout below the title
    year_y = title_bottom + 6
    tl_y = year_y + 158
    sub_y = tl_y + 58
    rows_top = sub_y + 64
    row_h = 94
    rows_bottom = rows_top + N * row_h
    note_y = rows_bottom + 18

    # timeline base
    tl_x0, tl_x1 = 80, W - 80
    d0.line((tl_x0, tl_y, tl_x1, tl_y), fill=DIM, width=4)
    span = y1 - y0
    step = 5 if span <= 40 else 10
    for y in range(y0, y1 + 1):
        if (y - y0) % step == 0 or y == y1:
            xx = tl_x0 + (tl_x1 - tl_x0) * (y - y0) / span
            d0.line((xx, tl_y - 10, xx, tl_y + 10), fill=DIM, width=3)
    d0.text((tl_x0, tl_y + 18), str(y0), font=F_TICK, fill=MUTED)
    d0.text((tl_x1 - text_w(d0, str(y1), F_TICK), tl_y + 18), str(y1), font=F_TICK, fill=MUTED)
    d0.text((60, sub_y), cfg["subtitle"], font=F_SUB, fill=MUTED)
    d0.text((60, note_y + 54), cfg["source"], font=F_SRC, fill=DIM)

    name_x = 150
    bar_x0 = 150
    bar_maxw = W - bar_x0 - 370
    bar_h = 36

    disp_pos = {n: None for n in names}
    lead_scale = None

    tmpdir = os.path.dirname(os.path.abspath(out_path))
    wav = os.path.join(tmpdir, "_rankrace_audio.wav")
    year_times = [intro + i * per_year for i in range(1, len(years))]
    make_audio(wav, frames / FPS, year_times, event_times)

    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav,
           "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out_path]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    for f in range(frames):
        tsec = f / FPS
        p = (tsec - intro) / per_year
        p = max(0.0, min(len(years) - 1.0, p))
        k = int(math.floor(p))
        fr = ease(p - k) if k < len(years) - 1 else 0.0
        k2 = min(k + 1, len(years) - 1)
        cur = vals[:, k] * (1 - fr) + vals[:, k2] * fr
        year_f = y0 + p
        year_show = years[k2] if fr > 0.5 else years[k]

        order = np.argsort(-cur)
        rank = {names[i]: r for r, i in enumerate(order)}
        lead_v = cur[order[0]]
        lead_scale = lead_v if lead_scale is None else lead_scale + (lead_v - lead_scale) * 0.25

        img = bg.copy()
        d = ImageDraw.Draw(img)

        # year + timeline dot
        ys = str(year_show)
        yw = text_w(d, ys, F_YEAR)
        xx = tl_x0 + (tl_x1 - tl_x0) * (year_f - y0) / span
        d.line((tl_x0, tl_y, xx, tl_y), fill=ACCENT, width=4)
        yx = min(max(xx - yw / 2, 60), W - 60 - yw)
        d.text((yx, year_y), ys, font=F_YEAR, fill=INK)
        d.ellipse((xx - 13, tl_y - 13, xx + 13, tl_y + 13), fill=INK, outline=ACCENT, width=4)

        # rows: draw lower ranks first so climbers pass over them
        for i in sorted(range(len(names)), key=lambda i: -rank[names[i]]):
            n = names[i]
            r = rank[n]
            target = float(r)
            if disp_pos[n] is None:
                disp_pos[n] = target
            disp_pos[n] += (target - disp_pos[n]) * 0.22
            pos = disp_pos[n]
            if pos > N - 0.02 + 0.98:
                continue
            alpha = 1.0 if pos <= N - 1 else max(0.0, 1 - (pos - (N - 1)))
            if alpha <= 0.02:
                continue
            ry = rows_top + pos * row_h
            v = cur[i]
            bw = max(8, bar_maxw * v / lead_scale) if lead_scale > 0 else 8
            bw = min(bw, bar_maxw * 1.02)
            is_lead = r == 0

            layer = Image.new("RGBA", (W, row_h + 10), (0, 0, 0, 0))
            ld = ImageDraw.Draw(layer)
            # rank number
            rk = f"{r + 1:02d}"
            ld.text((60, 30), rk, font=F_RANK, fill=ACCENT if is_lead else MUTED)
            # flag + name above the bar
            layer.alpha_composite(flags[n], (name_x, 4))
            ld.text((name_x + 68, 0), n, font=F_NAME, fill=INK)
            # bar
            bt = 48
            if is_lead:
                g = bar_gradient(bw, bar_h).convert("RGBA")
                layer.paste(g, (bar_x0, bt), rounded_mask(bw, bar_h, 10))
            else:
                ld.rounded_rectangle((bar_x0, bt, bar_x0 + bw, bt + bar_h - 1), 10, fill=BAR, outline=BAR_EDGE, width=2)
            ld.text((bar_x0 + bw + 18, bt - 1), fmt(v, unit), font=F_VAL, fill=INK if is_lead else (205, 214, 232))
            if alpha < 1:
                a = layer.getchannel("A").point(lambda q: int(q * alpha))
                layer.putalpha(a)
            img.paste(layer, (0, int(ry)), layer)

        d = ImageDraw.Draw(img)
        # footer note or current event
        ev_txt, ev_a = None, 0
        for ey, txt in events.items():
            et = intro + (ey - y0) * per_year
            if et - 0.1 <= tsec <= et + 3.2:
                ev_txt = txt
                ev_a = min(1, (tsec - et + 0.1) / 0.3) * min(1, (et + 3.2 - tsec) / 0.4)
        if ev_txt and ev_a > 0:
            col = tuple(int(c * ev_a + b * (1 - ev_a)) for c, b in zip(EVENT, BG_BOT))
            d.text((60, note_y), ev_txt, font=F_EVENT, fill=col)
        else:
            d.text((60, note_y + 6), cfg.get("note", "Bars rescale to the #1 country each year"), font=F_NOTE, fill=(150, 160, 120))

        # hook over the first seconds and closing line at the end
        overlay = None
        if tsec < intro + 0.4 and cfg.get("hook"):
            a = min(1, tsec / 0.25) * min(1, (intro + 0.4 - tsec) / 0.4)
            overlay = (cfg["hook"], a)
        end_start = intro + run + 0.6
        if tsec >= end_start and cfg.get("closing"):
            overlay = (cfg["closing"], min(1, (tsec - end_start) / 0.4))
        if overlay:
            txt, a = overlay
            panel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            pd = ImageDraw.Draw(panel)
            lines = wrap(pd, txt, F_HOOK, W - 180)
            lh = 76
            bh = lh * len(lines) + 70
            top = rows_top + (N * row_h - bh) // 2
            pd.rounded_rectangle((60, top, W - 60, top + bh), 28, fill=(6, 10, 22, 235), outline=ACCENT + (255,), width=3)
            yy = top + 35
            for ln in lines:
                pd.text(((W - text_w(pd, ln, F_HOOK)) / 2, yy), ln, font=F_HOOK, fill=INK)
                yy += lh
            pa = panel.getchannel("A").point(lambda q: int(q * a))
            panel.putalpha(pa)
            img.paste(panel, (0, 0), panel)

        ff.stdin.write(img.tobytes())
        if preview and f in (int(FPS * 0.8),):
            img.save(out_path.replace(".mp4", "_hook.png"))

    ff.stdin.close()
    ff.wait()
    os.remove(wav)
    if ff.returncode:
        raise SystemExit("ffmpeg failed")


def snapshot(cfg, out_png, year, flag_dir=None):
    """Render one still frame at a given year (for checking the layout)."""
    c = dict(cfg)
    c["hook"] = None
    c["closing"] = None
    years = c["years"]
    k = years.index(year)
    c["years"] = years[: k + 1]
    c["intro_seconds"] = 0
    c["outro_seconds"] = 1.0
    c["seconds_per_year"] = 0.05
    tmp = out_png + ".mp4"
    render(c, tmp, flag_dir)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-sseof", "-0.1", "-i", tmp, "-frames:v", "1", out_png], check=True)
    os.remove(tmp)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("topic")
    ap.add_argument("out")
    ap.add_argument("--flags")
    ap.add_argument("--preview", action="store_true")
    ap.add_argument("--still", type=int, help="render a single PNG at this year")
    a = ap.parse_args()
    cfg = json.load(open(a.topic))
    if a.still:
        snapshot(cfg, a.out, a.still, a.flags)
    else:
        render(cfg, a.out, a.flags, a.preview)
