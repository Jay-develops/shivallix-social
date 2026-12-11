"""Toilet flush: a side cutaway showing the flap, the hidden siphon tube, the gurgle and the bucket trick."""
import math
import random

from mathutils import Vector

import lib as L


def build(tl):
    f = tl.f
    rnd = random.Random(7)
    L.world(L.hexc("#9FD5F5"), 0.35)
    L.room("#9FD5F5", "#B8BFCB", wall_mat=L.checker_mat("tiles", "#8FCDF3", "#7BBFEA", 14.0, 0.3),
           floor_mat=L.checker_mat("floortiles", "#C9CED8", "#A9B0BD", 10.0, 0.35))
    L.studio((0.1, 0, 0.8), 900, 380, 600)
    L.camera(40)

    # ---------------- the toilet (side view: bowl to the left, tank to the right)
    cer = L.mat("ceramic", "#ECEBE6", 0.2, coat=0.6)
    capm = L.mat("ceramic_cut", "#DCD6CA", 0.6, coat=0)
    parts = [
        L.box("tbase", (0.34, 0.36, 0.34), (0.02, 0, 0.17), cer, bevel=0.05),
        L.sphere("tbowl", 0.3, (-0.12, 0, 0.5), cer, (1.35, 1.0, 0.72)),
        L.torus("tseat", 0.3, 0.05, (-0.12, 0, 0.68), L.mat("seat", "#FFFFFF", 0.3, coat=0.6), (0, 0, 0), 64, 12),
        L.box("ttank", (0.26, 0.5, 0.52), (0.38, 0, 0.93), cer, bevel=0.03),
        L.box("tlid", (0.3, 0.54, 0.05), (0.38, 0, 1.21), cer, bevel=0.015),
    ]
    for o in parts[2:3]:
        o.scale = (1.35, 1.0, 0.6)
    body = L.join("toilet", parts)
    back, front = L.split(body, (0, 0, 0.6), (0, -1, 0), capm)
    handle_piv = L.empty("handle_piv", (0.26, 0.12, 1.12))
    handle = L.box("handle", (0.12, 0.03, 0.025), (0.2, 0.12, 1.12), L.mat("chrome", "#C9CED6", 0.15, metal=1.0))
    L.parent(handle, handle_piv)

    ch = L.character("guy", (-1.05, -0.25, 0), scale=0.9)

    # ---------------- t01: the slice
    cut = f("t01", 2.0)
    L.laser("laser", cut, (0.12, 0, 0.66), 1.4, 1.1, axis="y")
    L.loc(front, cut + 11, front.location.copy())
    L.loc(front, cut + 24, front.location + Vector((-0.9, -0.35, 0.6)))
    L.rot(front, cut + 11, (0, 0, 0))
    L.rot(front, cut + 24, (math.radians(-25), 0, math.radians(12)))
    L.pop_out(front, cut + 26, 6)
    L.visible(front, 1, cut + 33)
    L.arms(ch, f("t01"), 20, 20)
    L.arms(ch, cut + 8, 150, 150)
    L.jump(ch, cut + 8, 0.2, 12)
    L.mouth(ch, cut + 8, True)
    L.arms(ch, f("t02"), 20, 20)
    L.cam(1, (-0.55, -3.6, 1.15), (-0.35, 0, 0.75), 40)
    L.cam(cut, (-0.35, -3.2, 1.05), (-0.15, 0, 0.7))
    L.cam(f("t02") - 1, (-0.2, -2.9, 1.0), (0.0, 0, 0.7))

    # ---------------- inside parts, drawn just in front of the cut face
    Y = -0.035
    water = L.mat("water", "#2E9BFF", 0.05, coat=0.3, emit=0.6, alpha=0.85)
    tube_m = L.mat("tubeglass", "#9FD8FF", 0.1, coat=0.5, emit=0.0, alpha=0.55)
    inside = []
    # tank water (level animated)
    TB, TH = 0.71, 0.36
    tw = L.box("tankwater", (0.2, 0.03, TH), (0.38, Y, TB + TH / 2), water)
    inside.append(tw)
    # flap over the tank hole
    flap_piv = L.empty("flap_piv", (0.3, Y - 0.01, 0.715))
    flap = L.cyl("flap", 0.055, 0.025, (0.355, Y - 0.01, 0.715), L.mat("rubber", "#E5333B", 0.4, coat=0.3))
    L.parent(flap, flap_piv)
    inside.append(flap)
    pipe_pts = [(0.355, Y, 0.7), (0.3, Y, 0.66), (0.15, Y, 0.64), (0.06, Y, 0.63)]
    pipe = L.tube("rimpipe", pipe_pts, 0.03, L.mat("pipe", "#B7C2CF", 0.4, coat=0.2))
    inside.append(pipe)
    # bowl water
    bw = L.sphere("bowlwater", 0.2, (-0.15, Y - 0.005, 0.34), water, (1.0, 0.1, 0.32))
    inside.append(bw)
    # the hidden siphon tube (S bend up and over, down to the drain)
    sp = [(-0.06, Y, 0.3), (0.06, Y, 0.36), (0.13, Y, 0.5), (0.2, Y, 0.56), (0.27, Y, 0.5),
          (0.28, Y, 0.3), (0.22, Y, 0.1), (0.2, Y, -0.05)]
    st = L.tube("siphon", sp, 0.045, tube_m)
    inside.append(st)
    for o in inside:
        L.visible(o, cut + 11)
    L.marker("flap", (0.36, -0.1, 0.72))
    L.marker("tube", (0.2, -0.1, 0.6))
    L.marker("air", (0.19, -0.1, 0.56))

    # ---------------- t02: press the handle, flap lifts
    L.rot(handle_piv, f("t02", 0.2), (0, 0, 0))
    L.rot(handle_piv, f("t02", 0.45), (0, math.radians(-28), 0))
    L.rot(handle_piv, f("t03", 1.6), (0, math.radians(-28), 0))
    L.rot(handle_piv, f("t03", 2.0), (0, 0, 0))
    L.rot(flap_piv, f("t02", 0.5), (0, 0, 0))
    L.rot(flap_piv, f("t02", 0.8), (0, math.radians(55), 0))
    L.rot(flap_piv, f("t04"), (0, math.radians(55), 0))
    L.rot(flap_piv, f("t04", 0.4), (0, 0, 0))
    L.cam(f("t02"), (0.3, -1.9, 1.0), (0.32, 0, 0.88), 40)
    L.cam(f("t03") - 1, (0.3, -1.75, 0.98), (0.32, 0, 0.86))

    # ---------------- t03: the whole tank rushes in
    t0, t1 = f("t03", 0.1), f("t03", 1.6)
    for k, fr_ in enumerate(range(t0, t1 + 1, 3)):
        u = (fr_ - t0) / max(1, t1 - t0)
        h = TH * (1 - 0.9 * u)
        L.loc(tw, fr_, (0.38, Y, TB + h / 2))
        L.scl(tw, fr_, (1, 1, h / TH))
    L.stream("rush", [(0.355, Y - 0.04, 0.69)] + [(x, Y - 0.04, z) for x, _, z in pipe_pts[1:]] +
             [(-0.05, Y - 0.04, 0.55), (-0.15, Y - 0.04, 0.4)], t0, t1, 40, water, 0.03, 14, 3, 0.012)
    L.scl(bw, t0, (1.0, 0.1, 0.32))
    L.scl(bw, t1, (1.15, 0.1, 0.62))
    L.cam(f("t03"), (0.0, -2.6, 0.85), (0.05, 0, 0.6))
    L.cam(f("t04") - 1, (0.05, -2.4, 0.82), (0.08, 0, 0.58))

    # ---------------- t04: the hidden tube lights up
    L.emit_key(tube_m, f("t04", 0.5), 0.0)
    L.emit_key(tube_m, f("t04", 0.9), 4.0)
    L.emit_key(tube_m, f("t06", 1.5), 4.0)
    L.emit_key(tube_m, f("t07"), 0.6)
    L.cam(f("t04"), (0.1, -1.6, 0.6), (0.12, 0, 0.42), 40)
    L.cam(f("t05") - 1, (0.1, -1.45, 0.58), (0.12, 0, 0.42))

    # ---------------- t05: siphon pulls everything down
    s0, s1 = f("t05", 0.4), f("t06", 0.3)
    L.stream("siphonflow", [(x, Y - 0.05, z) for x, _, z in [(-0.15, 0, 0.36)] + sp], s0, s1, 60, water, 0.033, 18, 4, 0.01)
    L.scl(bw, s0, (1.15, 0.1, 0.62))
    L.scl(bw, s1, (0.9, 0.1, 0.16))
    L.cam(f("t05"), (0.05, -2.3, 0.72), (0.06, 0, 0.42))
    L.cam(f("t06") - 1, (0.05, -2.1, 0.7), (0.08, 0, 0.42))

    # ---------------- t06: gurgle, air gets in
    bub_m = L.mat("bubble", "#FFFFFF", 0.05, coat=0.8, emit=0.8, alpha=0.8)
    L.stream("bubbles", [(x, Y - 0.06, z) for x, _, z in [(-0.12, 0, 0.32)] + sp[:4]], f("t06", 0.3), f("t06", 2.2), 18,
             bub_m, 0.028, 16, 9, 0.015)
    L.cam(f("t06"), (0.15, -1.5, 0.6), (0.14, 0, 0.45), 40)
    L.cam(f("t07") - 1, (0.15, -1.4, 0.6), (0.14, 0, 0.46))

    # ---------------- t07: the bucket trick
    L.loc(ch["root"], f("t07") - 1, (-1.05, -0.25, 0))
    L.loc(ch["root"], f("t07"), (-0.75, -0.25, 0))
    bucket = L.join("bucket", [
        L.cyl("bk", 0.13, 0.22, (-0.42, -0.1, 1.08), L.mat("bucket", "#FF7A1A", 0.35, coat=0.5), r2=0.16),
        L.cyl("bkw", 0.14, 0.02, (-0.42, -0.1, 1.17), water),
    ])
    L.visible(bucket, f("t07"), f("t08"))
    L.pop_in(bucket, f("t07"), dur=8)
    L.arms(ch, f("t07"), 20, 20)
    L.arms(ch, f("t07", 0.3), 20, 110)
    pour = f("t07", 0.9)
    L.rot(bucket, pour, (0, 0, 0))
    L.rot(bucket, pour + 10, (0, math.radians(75), 0))
    L.rot(bucket, f("t08") - 2, (0, math.radians(75), 0))
    L.stream("pour", [(-0.3, -0.1, 1.12), (-0.18, -0.06, 0.9), (-0.15, -0.06, 0.5)], pour + 6, pour + 30, 36, water,
             0.035, 12, 5, 0.03)
    L.scl(bw, f("t07"), (0.9, 0.1, 0.16))
    L.scl(bw, pour + 30, (1.15, 0.1, 0.62))
    L.stream("siphon2", [(x, Y - 0.05, z) for x, _, z in [(-0.15, 0, 0.36)] + sp], pour + 28, f("t08"), 40, water,
             0.033, 18, 6, 0.01)
    L.scl(bw, f("t08") - 2, (0.95, 0.1, 0.2))
    L.cam(f("t07"), (-0.4, -3.0, 1.0), (-0.25, 0, 0.7), 40)
    L.cam(f("t08") - 1, (-0.35, -2.8, 1.0), (-0.22, 0, 0.7))

    # ---------------- t08: did you know?
    qm = L.mat("qmark", "#FFD21F", 0.3, coat=0.5, emit=0.3)
    for i, (x, z) in enumerate(((-1.3, 1.85), (-0.35, 1.7))):
        q = L.text3d(f"q{i}", "?", (x, -0.3, z), 0.4, qm)
        L.pop_in(q, f("t08", 0.2 + 0.25 * i), (1, 1, 1), 8)
        L.visible(q, f("t08"))
    L.arms(ch, f("t08"), 150, 150)
    L.mouth(ch, f("t08"), True)
    L.loc(ch["root"], f("t08") - 1, (-0.75, -0.25, 0))
    L.loc(ch["root"], f("t08"), (-0.85, -0.3, 0))
    L.cam(f("t08"), (-0.45, -3.9, 1.2), (-0.35, 0, 0.85), 40)
    L.cam(tl.frames, (-0.4, -3.5, 1.15), (-0.33, 0, 0.85))
