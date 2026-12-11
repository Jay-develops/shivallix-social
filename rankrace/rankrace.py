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


def fmt(v, unit, prefix=""):
    a = abs(v)
    if a >= 1e15:
        s = f"{v/1e12:,.0f}T"
    elif a >= 1e14:
        s = f"{v/1e12:.0f}T"
    elif a >= 1e12:
        s = f"{v/1e12:.1f}T"
    elif a >= 1e9:
        s = f"{v/1e9:.0f}B" if a >= 1e11 else f"{v/1e9:.1f}B"
    elif a >= 1e6:
        s = f"{v/1e6:.0f}M" if a >= 1e7 else f"{v/1e6:.1f}M"
    elif a >= 1e3:
        s = f"{v/1e3:.0f}K" if a >= 1e4 else f"{v/1e3:.1f}K"
    else:
        s = f"{v:.0f}"
    return prefix + s + unit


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


PALETTE = [(46, 196, 182), (86, 140, 255), (255, 138, 92), (178, 112, 255), (255, 196, 64),
           (64, 190, 120), (240, 90, 130), (80, 200, 235), (200, 150, 90), (150, 160, 200),
           (230, 110, 70), (110, 120, 240)]


def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c)


def bar_image(w, h, col, lead):
    """Rounded bar with a vertical sheen, soft drop shadow and (leader) glow."""
    w = max(int(w), 30)
    r = min(18, w // 2)
    pad = 26
    im = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    # shadow / glow
    sh = Image.new("L", im.size, 0)
    ImageDraw.Draw(sh).rounded_rectangle((pad, pad + 6, pad + w, pad + h + 6), r, fill=170 if not lead else 230)
    sh = sh.filter(ImageFilter.GaussianBlur(12 if lead else 8))
    shadow_col = shade(col, 0.9) if lead else (0, 0, 0)
    im.paste(Image.new("RGBA", im.size, shadow_col + (255,)), (0, 0), sh)
    # body: top lighter, bottom darker
    y = np.linspace(0, 1, h)[:, None, None]
    top = np.array(shade(col, 1.18))[None, None, :]
    bot = np.array(shade(col, 0.78))[None, None, :]
    body = (top * (1 - y) + bot * y).repeat(w, axis=1)
    body_im = Image.fromarray(np.clip(body, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    m = rounded_mask(w, h, r)
    im.paste(body_im, (pad, pad), m)
    # thin highlight line along the top
    ImageDraw.Draw(im).rounded_rectangle((pad + 6, pad + 4, pad + w - 6, pad + 7), 2, fill=(255, 255, 255, 60))
    return im, pad


def shadow_text(img, xy, s, f, fill, blur=4, alpha=200):
    x, y = xy
    l = Image.new("L", img.size, 0)
    ImageDraw.Draw(l).text((x + 2, y + 3), s, font=f, fill=alpha)
    l = l.filter(ImageFilter.GaussianBlur(blur))
    img.paste(Image.new("RGBA", img.size, (0, 0, 0, 255)) if img.mode == "RGBA" else (0, 0, 0), (0, 0), l)
    ImageDraw.Draw(img).text((x, y), s, font=f, fill=fill)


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
    for i in range(len(entries)):
        row = vals[i]
        ok = ~np.isnan(row)
        if ok.sum() == 0:
            row[:] = 0
        else:
            row[:] = np.interp(np.arange(len(row)), np.where(ok)[0], row[ok], left=0, right=row[ok][-1])
    flags = load_flags(entries, flag_dir, size=(60, 40))
    colors = {}
    for e in entries:
        colors[e["name"]] = tuple(e["color"]) if e.get("color") else None
    order0 = np.argsort(-vals.max(axis=1))
    for j, i in enumerate(order0):
        if colors[names[i]] is None:
            colors[names[i]] = PALETTE[j % len(PALETTE)]

    run = per_year * (len(years) - 1)
    total = intro + run + outro
    frames = int(total * FPS)
    if preview:
        frames = min(frames, FPS * 4)

    events = {}
    lead_prev = None
    for k, y in enumerate(years):
        lead = names[int(np.argmax(vals[:, k]))]
        if lead_prev and lead != lead_prev:
            events[y] = cfg.get("leader_change_text", "{year}: {new} takes #1").format(
                year=y, new=lead, old=lead_prev)
        lead_prev = lead
    # optional: callouts when a lower podium spot changes hands for good
    for rk in cfg.get("auto_event_ranks", []):
        hold = cfg.get("auto_event_hold_years", 3)
        holder = [names[int(np.argsort(-vals[:, k])[rk - 1])] for k in range(len(years))]
        for k in range(1, len(years)):
            if holder[k] != holder[k - 1] and all(h == holder[k] for h in holder[k:k + hold]) \
                    and years[k] not in events:
                events[years[k]] = cfg.get("auto_event_text", "{year}: {new} takes #{rank}").format(
                    year=years[k], new=holder[k], old=holder[k - 1], rank=rk)
    for y, txt in cfg.get("events", {}).items():
        events[int(y)] = txt
    event_times = [intro + (y - y0) * per_year for y in events]

    # ---- fonts for this layout ----
    f_brand = font("Inter-Bold.otf", 30)
    f_kick = font("Inter-Bold.otf", 32)
    f_title = font("InterDisplay-Black.otf", 74)
    f_year = font("InterDisplay-Black.otf", 120)
    f_tick = font("Inter-SemiBold.otf", 30)
    f_sub = font("Inter-SemiBold.otf", 36)
    f_rank = font("InterDisplay-Black.otf", 42)
    f_name = font("Inter-ExtraBold.otf", 42)
    f_val = font("InterDisplay-Black.otf", 50)
    f_event = font("InterDisplay-Bold.otf", 46)
    f_src = font("Inter-Medium.otf", 30)
    f_hook = font("InterDisplay-Black.otf", 72)

    bg = gradient_bg().convert("RGBA")
    d0 = ImageDraw.Draw(bg)
    # brand
    bx, by = 60, 110
    d0.rounded_rectangle((bx, by + 6, bx + 44, by + 30), 5, outline=ACCENT, width=3)
    for i in range(1, 4):
        d0.line((bx + i * 11, by + 6, bx + i * 11, by + 16), fill=ACCENT, width=3)
    d0.text((bx + 60, by), "THE WORLD TO SCALE", font=f_brand, fill=(210, 218, 236))
    x = 60
    for ch in cfg["kicker"].upper():
        d0.text((x, 178), ch, font=f_kick, fill=ACCENT)
        x += text_w(d0, ch, f_kick) + 6
    ty = 218
    for line in wrap(d0, cfg["title"], f_title, W - 120):
        d0.text((60, ty), line, font=f_title, fill=INK)
        ty += 82
    year_y = ty + 6                       # big year, left
    tl_y = year_y + 150                   # timeline under it
    rows_top = tl_y + 70
    rows_bottom = 1560
    row_h = (rows_bottom - rows_top) / N
    bar_h = int(min(84, row_h - 18))
    tl_x0, tl_x1 = 60, W - 60
    span = y1 - y0
    d0.rounded_rectangle((tl_x0, tl_y - 3, tl_x1, tl_y + 3), 3, fill=(40, 50, 78))
    step = 5 if span <= 40 else 10
    for y in range(y0, y1 + 1):
        if (y - y0) % step == 0 or y == y1:
            xx = tl_x0 + (tl_x1 - tl_x0) * (y - y0) / span
            d0.ellipse((xx - 4, tl_y - 4, xx + 4, tl_y + 4), fill=(70, 84, 120))
    d0.text((tl_x0, tl_y + 16), str(y0), font=f_tick, fill=MUTED)
    d0.text((tl_x1 - text_w(d0, str(y1), f_tick), tl_y + 16), str(y1), font=f_tick, fill=MUTED)
    sub = cfg["subtitle"]
    d0.text((W - 60 - text_w(d0, sub, f_sub), year_y + 72), sub, font=f_sub, fill=(170, 182, 210)) if text_w(d0, sub, f_sub) < 560 else None
    src_y = 1690
    for i, ln in enumerate(wrap(d0, cfg["source"], f_src, W - 120)):
        d0.text((60, src_y + i * 38), ln, font=f_src, fill=(150, 162, 192))

    rank_x = 60
    bar_x0 = 130
    bar_maxw = W - bar_x0 - 350     # room for the value at the bar end

    # rank of every entry at every whole year; positions ease between them
    R = np.argsort(np.argsort(-vals, axis=0, kind="stable"), axis=0).astype(float)
    lead_scale = None

    tmpdir = os.path.dirname(os.path.abspath(out_path))
    wav = os.path.join(tmpdir, "_rankrace_audio.wav")
    year_times = [intro + i * per_year for i in range(1, len(years))]
    make_audio(wav, frames / FPS, year_times, event_times)

    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav,
           "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p",
           "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out_path]
    ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)

    for f in range(frames):
        tsec = f / FPS
        p = (tsec - intro) / per_year
        p = max(0.0, min(len(years) - 1.0, p))
        k = int(math.floor(p))
        k2 = min(k + 1, len(years) - 1)
        fr = (p - k) if k < len(years) - 1 else 0.0
        cur = vals[:, k] * (1 - fr) + vals[:, k2] * fr       # linear: continuous motion
        year_f = y0 + p
        year_show = int(round(year_f))

        order = np.argsort(-cur)
        rank = {names[i]: r for r, i in enumerate(order)}
        lead_v = cur[order[0]]
        lead_scale = lead_v if lead_scale is None else lead_scale + (lead_v - lead_scale) * 0.18

        img = bg.copy()
        d = ImageDraw.Draw(img)

        # year + timeline progress
        ys = str(year_show)
        d.text((56, year_y), ys, font=f_year, fill=INK)
        xx = tl_x0 + (tl_x1 - tl_x0) * (year_f - y0) / span
        d.rounded_rectangle((tl_x0, tl_y - 3, xx, tl_y + 3), 3, fill=ACCENT)
        glow = Image.new("L", (80, 80), 0)
        ImageDraw.Draw(glow).ellipse((20, 20, 60, 60), fill=200)
        glow = glow.filter(ImageFilter.GaussianBlur(10))
        img.paste(Image.new("RGBA", (80, 80), ACCENT + (255,)), (int(xx) - 40, tl_y - 40), glow)
        d.ellipse((xx - 11, tl_y - 11, xx + 11, tl_y + 11), fill=INK)

        e = ease((fr - 0.3) / 0.4)
        posv = R[:, k] * (1 - e) + R[:, k2] * e
        for i in sorted(range(len(names)), key=lambda i: -posv[i]):
            n = names[i]
            pos = posv[i]
            r = int(round(pos))
            if pos >= N - 0.4:
                continue
            alpha = 1.0 if pos <= N - 1 else max(0.0, 1 - (pos - (N - 1)) / 0.6)
            v = cur[i]
            bw = bar_maxw * v / lead_scale if lead_scale > 0 else 0
            bw = max(30, min(bw, bar_maxw * 1.03))
            is_lead = r == 0
            ry = rows_top + pos * row_h + (row_h - bar_h) / 2

            layer = Image.new("RGBA", (W, int(row_h) + 60), (0, 0, 0, 0))
            oy = 30
            ld = ImageDraw.Draw(layer)
            rk = str(r + 1)
            rw = text_w(ld, rk, f_rank)
            ld.text((rank_x + (50 - rw) / 2, oy + (bar_h - 50) / 2), rk, font=f_rank,
                    fill=ACCENT if is_lead else (150, 162, 192))
            bim, pad = bar_image(bw, bar_h, colors[n], is_lead)
            layer.alpha_composite(bim, (bar_x0 - pad, oy - pad))
            fl = flags[n]
            val = fmt(v, unit, cfg.get("unit_prefix", ""))
            name_w = text_w(ld, n, f_name)
            label_w = fl.width + 14 + name_w + 18
            val_w = text_w(ld, val, f_val)
            limit = W - 70
            ty_ = oy + (bar_h - 52) / 2
            outside_end = bar_x0 + bw + 18 + label_w + val_w
            if bw >= label_w + 22 or outside_end > limit:   # name inside the bar
                lx = bar_x0 + 22
                layer.alpha_composite(fl, (int(lx), int(oy + (bar_h - fl.height) / 2)))
                shadow_text(layer, (lx + fl.width + 14, ty_), n, f_name, (255, 255, 255, 255), 3, 170)
                vx = max(bar_x0 + bw + 20, lx + label_w + 6)
            else:                              # name after the bar
                lx = bar_x0 + bw + 18
                layer.alpha_composite(fl, (int(lx), int(oy + (bar_h - fl.height) / 2)))
                ld.text((lx + fl.width + 14, ty_), n, font=f_name, fill=INK)
                vx = lx + label_w
            ld.text((vx, oy + (bar_h - 60) / 2), val, font=f_val, fill=INK if is_lead else (226, 232, 246))
            if alpha < 1:
                a = layer.getchannel("A").point(lambda q: int(q * alpha))
                layer.putalpha(a)
            img.alpha_composite(layer, (0, int(ry) - oy))

        d = ImageDraw.Draw(img)
        # event line (gold) between chart and source
        live = [(ey, txt) for ey, txt in sorted(events.items())
                if intro + (ey - y0) * per_year - 0.1 <= tsec]
        for ey, txt in live[-1:]:
            et = intro + (ey - y0) * per_year
            nxt = [intro + (e2 - y0) * per_year for e2 in events if e2 > ey]
            end = min([et + 3.4] + [n2 - 0.1 for n2 in nxt])
            if et - 0.1 <= tsec <= end:
                a = min(1, (tsec - et + 0.1) / 0.3) * min(1, (end - tsec) / 0.3)
                tw = text_w(d, txt, f_event)
                pill = Image.new("RGBA", (int(tw) + 56, 76), (0, 0, 0, 0))
                ImageDraw.Draw(pill).rounded_rectangle((0, 0, pill.width - 1, 75), 38, fill=(60, 46, 10, int(230 * a)), outline=EVENT + (int(255 * a),), width=3)
                ImageDraw.Draw(pill).text((28, 10), txt, font=f_event, fill=EVENT + (int(255 * a),))
                img.alpha_composite(pill, (60, 1590))

        overlay = None
        if tsec < intro + 0.4 and cfg.get("hook"):
            overlay = (cfg["hook"], min(1, tsec / 0.2) * min(1, (intro + 0.4 - tsec) / 0.4))
        end_start = intro + run + 0.6
        if tsec >= end_start and cfg.get("closing"):
            overlay = (cfg["closing"], min(1, (tsec - end_start) / 0.4))
        if overlay:
            txt, a = overlay
            dim = Image.new("RGBA", (W, H), (2, 4, 10, int(150 * a)))
            img.alpha_composite(dim)
            panel = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            pd = ImageDraw.Draw(panel)
            lines = wrap(pd, txt, f_hook, W - 200)
            lh = 86
            bh = lh * len(lines) + 90
            top = int(rows_top + (rows_bottom - rows_top - bh) / 2)
            pd.rounded_rectangle((60, top, W - 60, top + bh), 36, fill=(10, 18, 36, 245), outline=ACCENT + (255,), width=4)
            yy = top + 45
            for ln in lines:
                pd.text(((W - text_w(pd, ln, f_hook)) / 2, yy), ln, font=f_hook, fill=INK)
                yy += lh
            pa = panel.getchannel("A").point(lambda q: int(q * a))
            panel.putalpha(pa)
            img.alpha_composite(panel)

        ff.stdin.write(img.convert("RGB").tobytes())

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
