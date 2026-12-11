"""Clothing ink tag: rip it and ink ruins the shirt; inside are vials and a resonator; gates ping it; only the shop can unlock it."""
import math
import random

from mathutils import Vector

import bpy

import lib as L

R90 = math.radians(90)


def shirt(name, at, s=1.0, color="#18B3A3"):
    m = L.mat("shirt_" + color, color, 0.65, coat=0.05)
    x, y, z = at
    parts = [
        L.box(name + "_t", (0.8 * s, 0.05 * s, 0.95 * s), (x, y, z), m, bevel=0.02 * s),
        L.box(name + "_sl", (0.36 * s, 0.05 * s, 0.24 * s), (x - 0.5 * s, y, z + 0.33 * s), m, (0, math.radians(-35), 0), bevel=0.02 * s),
        L.box(name + "_sr", (0.36 * s, 0.05 * s, 0.24 * s), (x + 0.5 * s, y, z + 0.33 * s), m, (0, math.radians(35), 0), bevel=0.02 * s),
        L.torus(name + "_c", 0.11 * s, 0.025 * s, (x, y - 0.01 * s, z + 0.47 * s), L.mat("collar", "#0E8E81", 0.6), (R90, 0, 0), 48, 8),
    ]
    return L.join(name, parts)


def tag_body(name, T, r=0.16, depth=0.1):
    plast = L.mat("tagplastic", "#8E96A3", 0.35, coat=0.4)
    disc = L.cyl(name + "_d", r, depth, T, plast, (R90, 0, 0), 64, bevel=0.012)
    knob = L.sphere(name + "_k", 0.035, (T[0], T[1] - depth / 2, T[2]), L.mat("tagknob", "#5B626E", 0.3, coat=0.5), (1, 0.5, 1))
    return L.join(name, [disc, knob])


def build(tl):
    f = tl.f
    L.world(L.hexc("#E9D8FF"), 0.5)
    L.room("#E9D8FF", "#C99B6D", floor_mat=L.stripes_mat("wood", "#C99B6D", "#B9895B", 6.0))
    L.studio((0, 0, 1.1), 900, 380, 600)
    L.studio((8, 0, 1.0), 700, 300, 500)
    L.camera(40)
    capm = L.mat("tagcut", "#6F7783", 0.6, coat=0)

    # ---------------- shop rail and shirt
    L.cyl("rail", 0.025, 2.4, (0, 0.05, 1.86), L.mat("rail", "#C9CED6", 0.2, metal=1.0), (0, R90, 0))
    L.torus("hook", 0.05, 0.008, (0, 0.05, 1.83), L.mat("rail", "#C9CED6", 0.2, metal=1.0), (R90, 0, 0), 32, 8)
    L.cyl("hangerbar", 0.012, 0.7, (0, 0.0, 1.73), L.mat("rail", "#C9CED6", 0.2, metal=1.0), (0, R90, 0))
    sh = shirt("shirt", (0, 0, 1.25))
    T = Vector((0.24, -0.08, 0.98))

    # full tag (two halves, so it can be forced apart later)
    ta = tag_body("tagA", T)
    tL, tR = L.split(ta, T, (1, 0, 0), capm)

    # cutaway tag for the close-ups: back half + inside parts in front of the cut face
    tb = tag_body("tagB", T)
    tb_back, tb_front = L.split(tb, T, (0, -1, 0), capm)
    Y = T.y - 0.012
    glass = L.mat("vialglass", "#D8F0FF", 0.05, coat=0.8, alpha=0.6)
    ink = L.mat("ink", "#1B3BD6", 0.2, coat=0.6, emit=0.4)
    vials = []
    for k, x in enumerate((-0.065, 0.065)):
        vials.append(L.capsule(f"vial{k}", 0.026, 0.07, (T.x + x, Y, T.z + 0.01), glass))
        vials.append(L.capsule(f"vialink{k}", 0.018, 0.06, (T.x + x, Y - 0.003, T.z), ink))
    coil_m = L.mat("copper", "#D9822B", 0.25, metal=0.9, coat=0.3)
    coils = [L.torus(f"coil{k}", R, 0.006, (T.x, Y, T.z), coil_m, (R90, 0, 0), 64, 6) for k, R in enumerate((0.118, 0.128, 0.138))]
    pin_m = L.mat("pin", "#D6DBE3", 0.15, metal=1.0)
    pin = L.cyl("pin", 0.026, 0.03, (T.x, Y - 0.006, T.z), pin_m, (R90, 0, 0), 32)
    tb_root = L.empty("tagB_root", (0, 0, 0))
    for o in [tb_back] + vials + coils + [pin]:
        L.parent(o, tb_root)
    L.marker("vial", (T.x - 0.065, Y - 0.03, T.z + 0.02))
    L.marker("coil", (T.x + 0.135, Y - 0.03, T.z - 0.03))
    L.marker("pin", (T.x, Y - 0.03, T.z))

    ch = L.character("guy", (-0.75, -0.45, 0), scale=0.9)

    # ---------------- i01: rip it, it ruins the shirt
    L.arms(ch, f("i01"), 20, 20)
    L.arms(ch, f("i01", 0.4), 20, 95)
    L.shake(tL, f("i01", 0.5), f("i01", 1.0), 0.012, 2)
    L.shake(tR, f("i01", 0.5), f("i01", 1.0), 0.012, 2)
    s1 = f("i01", 1.0)
    shard_m = L.mat("shard", "#CFEAFF", 0.05, coat=0.9, alpha=0.7)
    for o in (tL, tR):
        L.visible(o, 1, s1)
        L.visible(o, f("i06"), f("i08"))
    L.burst("shardA", 18, T, s1, 30, shard_m, 0.03, 1.6, 0.8, -6.0, "shard", seed=2)
    L.burst("inkA", 26, T, s1, 30, ink, 0.03, 1.8, 0.9, -6.0, seed=5)
    rnd = random.Random(11)
    splat_m = L.mat("splat", "#1B3BD6", 0.25, coat=0.5)

    def splats(tag, n, f0, f1, spread):
        out = []
        for i in range(n):
            p = (T.x + rnd.uniform(-spread, spread) * 0.8, -0.03 - 0.002 * i, T.z + rnd.uniform(-spread, spread * 0.7))
            r = rnd.uniform(0.04, 0.1)
            o = L.cyl(f"{tag}{i}", r, 0.004, p, splat_m, (R90, 0, rnd.uniform(0, 3)), 24)
            o.scale = (rnd.uniform(0.8, 1.4), 1, rnd.uniform(0.6, 1.0))
            L.pop_in(o, f0 + 2 * i, dur=6)
            L.visible(o, f0, f1)
            out.append(o)
        return out

    splats("splatA", 7, s1 + 3, f("i02"), 0.28)
    L.mouth(ch, s1, True)
    L.jump(ch, s1, 0.18, 12)
    L.arms(ch, s1 + 2, 150, 150)
    L.cam(1, (-0.15, -3.3, 1.2), (-0.1, 0, 1.05), 40)
    L.cam(s1, (0.0, -2.6, 1.1), (0.05, 0, 1.0))
    L.cam(f("i02") - 1, (0.05, -2.4, 1.08), (0.1, 0, 1.0))

    # ---------------- i02: slice it open: vials of ink
    sl = f("i02", 0.2)
    L.visible(tb_root, f("i02"), f("i06"))
    L.visible(tb_root, f("i08"))
    L.visible(tb_front, f("i02"), sl + 30)
    L.laser("laser", sl, (T.x, T.y, T.z), 0.4, 0.4, axis="y")
    L.loc(tb_front, sl + 11, tb_front.location.copy())
    L.loc(tb_front, sl + 24, tb_front.location + Vector((0.05, -0.45, 0.15)))
    L.rot(tb_front, sl + 11, (0, 0, 0))
    L.rot(tb_front, sl + 24, (math.radians(-40), 0, math.radians(20)))
    L.pop_out(tb_front, sl + 24, 6)
    L.cam(f("i02"), (T.x, -1.15, T.z + 0.05), (T.x, 0, T.z), 40)
    L.cam(f("i03") - 1, (T.x, -0.95, T.z + 0.03), (T.x, 0, T.z))

    # ---------------- i03: the resonator
    L.emit_key(coil_m, f("i03", 0.4), 0.0)
    L.emit_key(coil_m, f("i03", 0.8), 6.0)
    L.emit_key(coil_m, f("i04"), 6.0)
    L.emit_key(coil_m, f("i04", 0.4), 0.0)
    L.cam(f("i03"), (T.x + 0.04, -0.9, T.z + 0.02), (T.x + 0.03, 0, T.z))
    L.cam(f("i04") - 1, (T.x + 0.05, -0.85, T.z + 0.02), (T.x + 0.04, 0, T.z))

    # ---------------- gate set (x = 8)
    G = 8.0
    gate_m = L.mat("gate", "#F4F6FA", 0.25, coat=0.6)
    blue_m = L.mat("gateblue", "#3BA4FF", 0.3, emit=3.0)
    red_m = L.mat("gatered", "#FF2D3D", 0.3, emit=9.0)
    reds = []
    for sx in (-1, 1):
        x = G + sx * 0.62
        L.box(f"gate{sx}", (0.12, 0.34, 1.5), (x, 0.25, 0.75), gate_m, bevel=0.03)
        L.box(f"gstrip{sx}", (0.13, 0.04, 1.2), (x, 0.08, 0.75), blue_m)
        r1 = L.box(f"gred{sx}", (0.14, 0.05, 1.22), (x, 0.075, 0.75), red_m)
        r2 = L.sphere(f"glamp{sx}", 0.07, (x, 0.25, 1.58), red_m)
        reds += [r1, r2]
    L.box("doormat", (1.0, 1.6, 0.02), (G, 0.2, 0.01), L.mat("mat", "#5B4B8A", 0.8))
    mini = shirt("mini", (0, 0, 0), 0.32)
    mtag = L.cyl("minitag", 0.05, 0.035, (0.08, -0.03, -0.06), L.mat("tagplastic", "#8E96A3", 0.35, coat=0.4), (R90, 0, 0), 32)
    held = L.join("held", [mini, mtag])

    # i04: the character walks out through the gates with the shirt
    a4 = f("i04")
    L.loc(ch["root"], a4 - 1, (-0.75, -0.45, 0))
    L.loc(ch["root"], a4, (G, 1.5, 0))
    L.loc(ch["root"], f("i05", 0.4), (G, 0.0, 0))
    L.rot(ch["root"], a4 - 1, (0, 0, 0))
    for k in range(a4, f("i05", 0.4), 8):
        L.rot(ch["root"], k, (0, math.radians(4 if (k // 8) % 2 else -4), 0))
    L.rot(ch["root"], f("i05", 0.4), (0, 0, 0))
    bpy.context.view_layer.update()
    held.location = ch["root"].matrix_world @ Vector((0.55, -0.12, 0.72))
    L.parent(held, ch["root"])
    L.visible(held, a4)
    L.arms(ch, a4, 20, 45)
    L.rings("pulseL", (G - 0.62, 0.0, 0.9), f("i04", 0.3), 3, 24, 1.1, "#7DD3FC", (R90, 0, 0), 26)
    L.rings("pulseR", (G + 0.62, 0.0, 0.9), f("i04", 0.3), 3, 24, 1.1, "#7DD3FC", (R90, 0, 0), 26)
    L.cam(a4, (G, -3.4, 1.25), (G, 0.4, 0.9), 35)
    L.cam(f("i05") - 1, (G, -3.1, 1.2), (G, 0.3, 0.9))

    # i05: the tag echoes back, alarm
    L.rings("echo", (G + 0.33 * 0.9, -0.15, 0.72), f("i05", 0.4), 3, 8, 0.7, "#FFD21F", (R90, 0, 0), 18)
    al = f("i05", 1.3)
    for o in reds:
        for k in range(al, tl.frames, 12):
            if f("i06") <= k < f("i09"):
                continue
            L.visible(o, k, k + 6)
    L.jump(ch, al, 0.25, 12)
    L.arms(ch, al + 2, 150, 150)
    L.mouth(ch, al, True)
    L.cam(f("i05"), (G, -2.9, 1.15), (G, 0.2, 0.9), 35)
    L.cam(f("i06") - 1, (G, -2.7, 1.15), (G, 0.2, 0.9))

    # ---------------- i06: force it open, vials shatter
    pr = f("i06", 0.3)
    for o, sx in ((tL, -1), (tR, 1)):
        L.loc(o, pr, o.location.copy())
        L.rot(o, pr, (0, 0, 0))
        L.loc(o, f("i06", 1.0), o.location + Vector((sx * 0.09, -0.02, 0)))
        L.rot(o, f("i06", 1.0), (0, 0, sx * math.radians(14)))
    s2 = f("i06", 1.1)
    L.burst("shardB", 20, T, s2, 30, shard_m, 0.03, 1.6, 0.8, -6.0, "shard", seed=8)
    L.burst("inkB", 30, T, s2, 30, ink, 0.03, 1.8, 0.9, -6.0, seed=9)
    L.cam(f("i06"), (T.x, -1.5, T.z + 0.05), (T.x, 0, T.z), 40)
    L.cam(f("i07") - 1, (T.x - 0.05, -1.7, T.z + 0.1), (T.x - 0.05, 0, T.z))

    # ---------------- i07: permanent ink everywhere
    splats("splatB", 11, s2 + 3, f("i08"), 0.34)
    L.cam(f("i07"), (0.05, -2.2, 1.15), (0.05, 0, 1.05), 40)
    L.cam(f("i08") - 1, (0.0, -2.6, 1.2), (0.0, 0, 1.05))

    # ---------------- i08: locked, only the shop's tool opens it
    L.shake(pin, f("i08", 0.4), f("i08", 1.2), 0.004, 2)
    lock_m = L.mat("lockgold", "#FFC21A", 0.25, metal=0.6, coat=0.6)
    lb = L.box("lockbody", (0.1, 0.04, 0.08), (T.x + 0.14, T.y - 0.12, T.z + 0.13), lock_m, bevel=0.012)
    ls = L.torus("lockshackle", 0.034, 0.009, (T.x + 0.14, T.y - 0.12, T.z + 0.175), L.mat("rail", "#C9CED6", 0.2, metal=1.0), (R90, 0, 0), 32, 8)
    for o in (lb, ls):
        L.pop_in(o, f("i08", 0.8), dur=8)
        L.visible(o, f("i08"), f("i09"))
    L.cam(f("i08"), (T.x + 0.05, -0.95, T.z + 0.06), (T.x + 0.05, 0, T.z + 0.04), 40)
    L.cam(f("i09") - 1, (T.x + 0.05, -0.85, T.z + 0.06), (T.x + 0.05, 0, T.z + 0.04))

    # ---------------- i09: by mistake?
    qm = L.mat("qmark", "#FFD21F", 0.3, coat=0.5, emit=0.3)
    for i, (x, z) in enumerate(((G - 0.35, 1.75), (G + 0.35, 1.85))):
        q = L.text3d(f"q{i}", "?", (x, -0.2, z), 0.35, qm)
        L.pop_in(q, f("i09", 0.4 + 0.25 * i), (1, 1, 1), 8)
        L.visible(q, f("i09"))
    L.arms(ch, f("i09"), 70, 70)
    L.tilt_head(ch, f("i09"), 0)
    L.tilt_head(ch, f("i09", 0.6), 12)
    L.cam(f("i09"), (G, -3.0, 1.25), (G, 0.2, 1.0), 35)
    L.cam(tl.frames, (G, -2.7, 1.2), (G, 0.2, 1.0))
