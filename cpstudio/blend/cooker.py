"""Pressure cooker: trapped steam, the weight, 120 degrees, the whistle, and the safety plug built to melt."""
import math
import random

from mathutils import Vector

import lib as L

R90 = math.radians(90)


def build(tl):
    f = tl.f
    rnd = random.Random(21)
    L.world(L.hexc("#FFD98A"), 0.35)
    L.room("#FFE7B3", "#D9D2C5", wall_mat=L.checker_mat("kitchentiles", "#FFD98A", "#FFCB66", 12.0, 0.3),
           floor_mat=L.checker_mat("kfloor", "#E7E1D6", "#CFC6B6", 8.0, 0.4))
    L.studio((0, 0, 1.3), 1000, 400, 650)
    L.camera(40)

    # counter and stove
    Z0 = 0.9
    L.box("counter", (3.2, 1.0, Z0), (0, 0.25, Z0 / 2), L.mat("counter", "#2FA79A", 0.4, coat=0.3), bevel=0.02)
    L.box("countertop", (3.3, 1.05, 0.05), (0, 0.25, Z0 + 0.02), L.mat("ctop", "#F4F1EA", 0.3, coat=0.4), bevel=0.01)
    L.box("stove", (0.8, 0.6, 0.06), (0, 0.05, Z0 + 0.07), L.mat("stove", "#24252B", 0.3, coat=0.6), bevel=0.01)
    flame_m = L.mat("flame", "#3D7BFF", 0.3, emit=12.0)
    flames = []
    for k in range(14):
        a = 2 * math.pi * k / 14
        fl = L.sphere(f"flame{k}", 0.03, (0.2 * math.cos(a), 0.2 * math.sin(a), Z0 + 0.12), flame_m, (0.6, 0.6, 1.6), 12, 6)
        L.shake(fl, 1, tl.frames, 0.01, 3, "scale")
        flames.append(fl)

    # the cooker (side cutaway)
    B = Z0 + 0.11
    steel = L.mat("steel", "#C7CDD6", 0.22, metal=1.0, coat=0.2)
    cutm = L.mat("steelcut", "#8C949F", 0.5, metal=0.4, coat=0)
    black = L.mat("bakelite", "#1C1C22", 0.35, coat=0.5)
    shell = L.join("cooker", [
        L.cyl("cbody", 0.36, 0.46, (0, 0, B + 0.23), steel, bevel=0.02),
        L.cyl("clid", 0.375, 0.06, (0, 0, B + 0.49), steel, r2=0.33, bevel=0.01),
    ])
    root = L.empty("cooker_root", (0, 0, 0))
    back, front = L.split(shell, (0, 0, B + 0.25), (0, -1, 0), cutm)
    L.parent(back, root)
    L.parent(front, root)
    L.box("bodyhandle", (0.42, 0.07, 0.06), (-0.56, 0, B + 0.4), black, bevel=0.02)
    hpiv = L.empty("lidhandle_piv", (0, 0, B + 0.5))
    lh = L.box("lidhandle", (0.44, 0.06, 0.05), (-0.56, 0, B + 0.53), black, bevel=0.02)
    L.parent(lh, hpiv)
    nozzle = L.cyl("nozzle", 0.022, 0.08, (0, 0, B + 0.56), steel)
    weight = L.join("weight", [L.cyl("wt", 0.055, 0.07, (0, 0, B + 0.63), black, bevel=0.01),
                               L.sphere("wtk", 0.03, (0, 0, B + 0.68), black)])
    plug_m = L.mat("plug", "#FF6A1A", 0.4, coat=0.3)
    plug = L.cyl("plug", 0.035, 0.035, (0.2, -0.02, B + 0.515), plug_m, bevel=0.008)
    for o in [L.bpy.data.objects["bodyhandle"], hpiv, nozzle, weight, plug]:
        L.parent(o, root)

    # inside: water and trapped steam, drawn just in front of the cut face
    Y = -0.02
    water = L.mat("cwater", "#3FA9FF", 0.05, coat=0.3, emit=0.5, alpha=0.85)
    wat = L.box("cwater", (0.66, 0.02, 0.11), (0, Y, B + 0.075), water)
    dal = L.box("cdal", (0.5, 0.02, 0.12), (0, Y - 0.005, B + 0.12), L.mat("daltin", "#B9C0CA", 0.3, metal=0.8))
    dals = L.box("cdalfood", (0.46, 0.022, 0.05), (0, Y - 0.006, B + 0.16), L.mat("dal", "#F2B705", 0.5, coat=0.2))
    steam_m = L.mat("steam", "#E9EEF3", 0.5, emit=0.25, alpha=0.6)
    puffs = []
    for i in range(26):
        o = L.sphere(f"puff{i}", rnd.uniform(0.025, 0.04), (0, Y - 0.01, B + 0.3), steam_m, seg=16, rings=8)
        puffs.append(o)
    inside = [wat, dal, dals] + puffs
    for o in inside:
        L.parent(o, root)
    L.marker("plug", (0.2, -0.06, B + 0.53))
    L.marker("weight", (0.0, -0.08, B + 0.64))
    L.marker("vent", (0.0, -0.06, B + 0.56))

    ch = L.character("guy", (-1.1, -0.45, 0), scale=0.9)

    # ---------------- p01: there's a part built to melt
    cut = f("p01", 1.6)
    L.laser("laser", cut, (0, 0, B + 0.25), 0.75, 0.95, axis="y")
    L.loc(front, cut + 11, front.location.copy())
    L.loc(front, cut + 24, front.location + Vector((0.9, -0.35, 0.6)))
    L.rot(front, cut + 11, (0, 0, 0))
    L.rot(front, cut + 24, (math.radians(-25), 0, math.radians(15)))
    L.pop_out(front, cut + 26, 6)
    L.visible(front, 1, cut + 33)
    for o in inside:
        L.visible(o, cut + 11)
    L.arms(ch, f("p01"), 20, 20)
    L.arms(ch, f("p01", 0.6), 20, 100)
    L.cam(1, (-0.55, -3.5, 1.75), (-0.4, 0, 1.3), 40)
    L.cam(f("p01", 1.2), (-0.15, -2.6, 1.65), (0.0, 0, 1.3))
    L.cam(f("p02") - 1, (0.0, -2.2, 1.6), (0.05, 0, 1.3))

    # ---------------- p02: lock the lid, steam has nowhere to go
    L.rot(hpiv, f("p02"), (0, 0, math.radians(-25)))
    L.rot(hpiv, f("p02", 0.3), (0, 0, 0))
    lo, hi = B + 0.2, B + 0.44
    speed_up = f("p07", 0.3)
    for i, o in enumerate(puffs):
        fstart = f("p02", 0.4) + i
        p = Vector((rnd.uniform(-0.28, 0.28), Y - 0.01, rnd.uniform(lo, hi)))
        fr_ = fstart
        while fr_ < f("p08", 0.6):
            step = 3 if fr_ >= speed_up else 6
            amp = 0.09 if fr_ >= speed_up else 0.05
            p = Vector((max(-0.29, min(0.29, p.x + rnd.uniform(-amp, amp))), p.y,
                        max(lo, min(hi, p.z + rnd.uniform(-amp, amp)))))
            L.loc(o, fr_, p)
            fr_ += step
        L.pop_in(o, fstart, dur=6)
        L.visible(o, fstart, f("p08", 0.7))
    L.cam(f("p02"), (0.05, -2.0, 1.5), (0.0, 0, B + 0.3), 40)
    L.cam(f("p03") - 1, (0.05, -1.85, 1.5), (0.0, 0, B + 0.32))

    # ---------------- p03: the weight holds it in
    wb = weight.location.copy()
    L.loc(weight, 1, wb)
    L.loc(weight, f("p03"), wb + Vector((0, 0, 0.35)))
    L.loc(weight, f("p03", 0.35), wb)
    L.loc(weight, f("p03", 0.45), wb + Vector((0, 0, 0.02)))
    L.loc(weight, f("p03", 0.55), wb)
    L.cam(f("p03"), (0.0, -1.3, B + 0.62), (0.0, 0, B + 0.52), 40)
    L.cam(f("p04") - 1, (0.02, -1.15, B + 0.6), (0.0, 0, B + 0.5))

    # ---------------- p04: boils at about 120 degrees
    TX = 0.6
    glass = L.mat("thermoglass", "#E6F4FF", 0.05, coat=0.9, alpha=0.22)
    tg = L.capsule("thermo", 0.05, 0.6, (TX, -0.25, B + 0.45), glass)
    tb = L.sphere("thermobulb", 0.07, (TX, -0.25, B + 0.08), L.mat("thermored", "#FF2D3D", 0.2, coat=0.6, emit=0.6))
    liquid = L.cyl("thermoliquid", 0.036, 0.6, (TX, -0.25, B + 0.45), L.mat("thermored", "#FF2D3D", 0.2, coat=0.6, emit=0.6))
    lbl = L.mat("thermolabel", "#333344", 0.4)
    t100 = L.text3d("t100", "100", (TX + 0.16, -0.25, B + 0.42), 0.09, lbl, 0.01)
    t120 = L.text3d("t120", "120", (TX + 0.18, -0.25, B + 0.62), 0.12, L.mat("t120", "#FF2D3D", 0.3, emit=1.5), 0.015)
    thermo = [tg, tb, liquid, t100, t120]
    for o in thermo[:4]:
        L.visible(o, f("p04"), f("p05"))
        L.pop_in(o, f("p04"), dur=8)
    L.visible(t120, f("p04", 2.3), f("p05"))
    L.pop_in(t120, f("p04", 2.3), (1, 1, 1), 8)

    def level(fr_, h):
        L.scl(liquid, fr_, (1, 1, max(0.001, h / 0.6)))
        L.loc(liquid, fr_, (TX, -0.25, B + 0.15 + h / 2))

    level(f("p04", 0.3), 0.05)
    level(f("p04", 1.4), 0.3)
    level(f("p04", 2.3), 0.5)
    L.cam(f("p04"), (0.35, -2.2, 1.5), (0.35, 0, 1.35), 40)
    L.cam(f("p05") - 1, (0.42, -2.0, 1.48), (0.42, 0, 1.35))

    # ---------------- p05: that's why dal cooks so fast
    bowl = L.join("bowl", [L.cyl("bowlb", 0.13, 0.12, (TX, -0.3, Z0 + 0.1), L.mat("bowlsteel", "#D5DAE1", 0.2, metal=1.0), r2=0.2),
                           L.cyl("bowldal", 0.19, 0.02, (TX, -0.3, Z0 + 0.165), L.mat("dalfood", "#F2B705", 0.45, coat=0.3))])
    L.pop_in(bowl, f("p05", 0.5), dur=8)
    L.visible(bowl, f("p05"), f("p06"))
    L.visible(bowl, f("p09"))
    clock = L.join("clock", [L.cyl("clk", 0.16, 0.04, (TX, -0.35, Z0 + 0.7), L.mat("clockface", "#FFFFFF", 0.3), (R90, 0, 0)),
                             L.torus("clkr", 0.16, 0.018, (TX, -0.35, Z0 + 0.7), L.mat("clockring", "#FF3B5C", 0.3, coat=0.5), (R90, 0, 0), 48, 8)])
    hand_piv = L.empty("clockhand_piv", (TX, -0.38, Z0 + 0.7))
    hand = L.box("clockhand", (0.016, 0.01, 0.12), (TX, -0.38, Z0 + 0.75), L.mat("hand", "#111111", 0.3))
    L.parent(hand, hand_piv)
    L.pop_in(clock, f("p05"), dur=8)
    L.visible(clock, f("p05"), f("p06"))
    L.visible(hand, f("p05"), f("p06"))
    L.rot(hand_piv, f("p05"), (0, 0, 0))
    L.rot(hand_piv, f("p06"), (0, math.radians(1440), 0))
    L.linear(hand_piv)
    L.cam(f("p05"), (0.45, -2.1, 1.45), (0.5, 0, 1.3), 40)
    L.cam(f("p06") - 1, (0.4, -2.3, 1.5), (0.45, 0, 1.3))

    # ---------------- p06: too much pressure lifts the weight: whistle
    w0 = f("p06", 0.9)
    for k in range(w0, f("p06", 2.4), 4):
        L.loc(weight, k, wb + Vector((0, 0, 0.05)))
        L.loc(weight, k + 2, wb + Vector((0, 0, 0.02)))
    L.loc(weight, f("p06", 2.5), wb)
    jet_m = L.mat("jet", "#EEF2F6", 0.4, emit=0.5, alpha=0.75)
    L.stream("jet", [(0, -0.02, B + 0.68), (0.03, -0.02, B + 1.0), (0.1, -0.02, B + 1.4)], w0, f("p06", 2.4), 46, jet_m, 0.045, 14, 4, 0.03)
    L.arms(ch, f("p06"), 20, 20)
    L.arms(ch, w0, 168, 168)
    L.jump(ch, w0, 0.18, 10)
    L.mouth(ch, w0, True)
    L.arms(ch, f("p07"), 20, 20)
    L.mouth(ch, f("p07"), False)
    L.cam(f("p06"), (-0.4, -3.2, 1.75), (-0.35, 0, 1.4), 40)
    L.cam(f("p07") - 1, (-0.35, -3.0, 1.75), (-0.32, 0, 1.4))

    # ---------------- p07: the vent gets blocked
    blob = L.sphere("blob", 0.03, (0, -0.03, B + 0.54), L.mat("blob", "#5A3A1A", 0.7), (1, 1, 1.3))
    L.parent(blob, root)
    L.pop_in(blob, f("p07", 0.4), dur=6)
    L.visible(blob, f("p07"), f("p09"))
    L.shake(root, f("p07", 1.0), f("p08", 0.6), 0.008, 2)
    L.cam(f("p07"), (0.0, -1.35, B + 0.6), (0.0, 0, B + 0.48), 40)
    L.cam(f("p08") - 1, (0.08, -1.3, B + 0.6), (0.06, 0, B + 0.48))

    # ---------------- p08: the safety plug melts and lets the steam out
    m0 = f("p08", 0.4)
    L.color_key(plug_m, m0, "#FF6A1A")
    L.emit_key(plug_m, m0, 0.0)
    L.color_key(plug_m, m0 + 12, "#FFC21A")
    L.emit_key(plug_m, m0 + 12, 5.0)
    L.scl(plug, m0, (1, 1, 1))
    L.scl(plug, m0 + 18, (1.5, 1.5, 0.25))
    L.loc(plug, m0, plug.location.copy())
    L.loc(plug, m0 + 18, plug.location + Vector((0, 0, -0.012)))
    L.stream("hiss", [(0.2, -0.03, B + 0.53), (0.28, -0.03, B + 0.85), (0.45, -0.03, B + 1.25)], m0 + 14, f("p09", 0.5), 50,
             jet_m, 0.045, 14, 6, 0.035)
    L.cam(f("p08"), (0.16, -1.4, B + 0.65), (0.14, 0, B + 0.52), 40)
    L.cam(f("p09") - 1, (0.2, -1.7, B + 0.7), (0.16, 0, B + 0.55))

    # ---------------- p09: how many whistles?
    L.stream("jet2", [(0, -0.02, B + 0.68), (0.03, -0.02, B + 1.0), (0.1, -0.02, B + 1.4)], f("p09", 0.1), f("p09", 1.0), 18,
             jet_m, 0.045, 14, 7, 0.03)
    num_m = L.mat("nums", "#FFD21F", 0.3, coat=0.5, emit=0.4)
    for i, (x, z) in enumerate(((-0.45, 2.25), (0.0, 2.4), (0.45, 2.25))):
        t = L.text3d(f"n{i}", str(i + 1), (x, -0.2, z), 0.32, num_m)
        L.pop_in(t, f("p09", 0.5 + 0.35 * i), (1, 1, 1), 8)
        L.visible(t, f("p09"))
    q = L.text3d("q", "?", (-1.05, -0.4, 1.95), 0.35, num_m)
    L.pop_in(q, f("p09", 1.6), (1, 1, 1), 8)
    L.visible(q, f("p09"))
    L.arms(ch, f("p09"), 20, 20)
    L.arms(ch, f("p09", 0.5), 20, 140)
    L.tilt_head(ch, f("p09", 0.5), 0)
    L.tilt_head(ch, f("p09", 1.0), 12)
    L.cam(f("p09"), (-0.35, -3.8, 1.85), (-0.3, 0, 1.55), 40)
    L.cam(tl.frames, (-0.3, -3.5, 1.82), (-0.28, 0, 1.55))
