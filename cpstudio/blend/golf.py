"""Golf ball: feathers -> leather featherie -> gutta-percha -> rubber thread -> nicked -> dimples."""
import math
import random

from mathutils import Vector

import lib as L


def build(tl):
    f = tl.f
    rnd = random.Random(4)
    L.world(L.hexc("#8FD8FF"), 0.5)
    L.room("#8FD8FF", "#45B04A", floor_mat=L.stripes_mat("grass", "#43AE48", "#4DBE52", 3.0))
    L.studio((0, 0, 1.1), 1000, 380, 600)
    cam = L.camera(40)
    TOP = 0.8
    C = Vector((0.25, 0, TOP + 0.36))
    ped = L.pedestal("ped", (0.25, 0, 0))
    # background props
    for i, (x, y, r, col) in enumerate([(-2.4, 2.8, 0.9, "#2E9E45"), (2.6, 3.0, 1.1, "#38B04E"), (-1.2, 3.3, 0.7, "#2E9E45")]):
        L.sphere(f"bush{i}", r, (x, y, r * 0.6), L.mat("bush", col, 0.6, coat=0.1), (1, 0.8, 0.8))
    L.cyl("pole", 0.03, 2.6, (1.7, 2.4, 1.3), L.mat("pole", "#FFFFFF", 0.3))
    flag = L.box("flag", (0.6, 0.02, 0.4), (2.0, 2.4, 2.35), L.mat("flagm", "#FF3B5C", 0.4))
    L.shake(flag, 1, tl.frames, 0.02, 10, "rotation_euler")
    tee_m = L.mat("tee", "#FFFFFF", 0.3)
    tee = L.cyl("tee", 0.05, 0.06, (C.x, 0, TOP + 0.02), tee_m, r2=0.03)
    for o in ped + [tee]:
        L.visible(o, 1, f("g08"))
        L.visible(o, f("g09"))

    ch = L.character("guy", (-0.75, -0.2, 0), scale=0.85)
    L.visible(ch["root"], 1, f("g03"))
    L.visible(ch["root"], f("g09"))  # back at the end
    cs = L.marker("stitch", (C.x, 0, C.z + 0.33))

    # ---------------- g01: featherie sliced, feathers explode
    leather = L.mat("leather", "#9A5B2E", 0.55, coat=0.15)
    inner = L.mat("feathercut", "#F3EBDD", 0.8, coat=0)
    old = L.sphere("old", 0.33, C, leather)
    seam = L.torus("oldseam", 0.333, 0.008, C, L.mat("seam", "#F6F0E2", 0.5), (0, math.radians(90), 0))
    seam2 = L.torus("oldseam2", 0.333, 0.008, C, L.mat("seam", "#F6F0E2", 0.5), (math.radians(90), 0, 0))
    old = L.join("old", [old, seam, seam2])
    a, b = L.split(old, C, (1, 0, 0), inner)
    cut = f("g01", 0.75)
    L.laser("laser1", cut, (C.x, 0, C.z), 1.0, 0.9)
    for half, sx in ((a, -1), (b, 1)):
        L.loc(half, cut + 11, half.location.copy())
        L.loc(half, cut + 20, half.location + Vector((sx * 0.4, 0, -0.05)))
        L.rot(half, cut + 11, (0, 0, 0))
        L.rot(half, cut + 20, (0, sx * math.radians(18), sx * math.radians(25)))
        L.visible(half, 1, f("g02", 0.4))
    fm = L.mat("feather", "#FBF6EC", 0.7, coat=0.1)
    L.burst("fth", 60, C, cut + 12, int((tl.s("g02") - tl.s("g01")) * 30 + 15), fm, 0.07, 2.4, 1.6, -0.9,
            "feather", drag=1.6, spread=1.3, seed=3, floor=0.03)
    L.jump(ch, cut + 10, 0.25, 14)
    L.arms(ch, f("g01"), 20, 20)
    L.arms(ch, cut + 10, 160, 150)
    L.mouth(ch, f("g01"), False)
    L.mouth(ch, cut + 10, True)
    L.arms(ch, f("g02", 1.0), 160, 150)
    L.arms(ch, f("g02", 1.5), 130, 170)
    L.cam(1, (0.1, -4.6, 1.45), (0.0, 0, 1.15), 40)
    L.cam(cut, (0.1, -4.2, 1.4), (0.0, 0, 1.15))
    L.cam(cut + 30, (0.15, -3.7, 1.35), (0.05, 0, 1.15))

    # ---------------- g02: a whole hat full
    hat_m = L.mat("hat", "#15151C", 0.3, coat=0.6)
    H0 = Vector((C.x, 0, TOP))
    crown = L.cyl("hatcrown", 0.26, 0.5, H0 + Vector((0, 0, 0.3)), hat_m)
    brim = L.cyl("hatbrim", 0.42, 0.03, H0 + Vector((0, 0, 0.06)), hat_m)
    band = L.cyl("hatband", 0.265, 0.08, H0 + Vector((0, 0, 0.12)), L.mat("band", "#E23B3B", 0.4))
    hat = L.join("hat", [crown, brim, band])
    L.pop_in(hat, f("g02", 0.1), dur=8)
    L.visible(hat, 1, f("g03"))
    L.marker("hat", (C.x + 0.2, 0, TOP + 0.45))
    L.stream("fall", [(C.x, 0, 2.6), (C.x, 0, TOP + 0.55)], f("g02", 0.3), f("g02", 2.3), 30, fm, 0.06, 14, 5)
    for i in range(22):
        a_ = rnd.uniform(0, 2 * math.pi)
        rr = rnd.uniform(0, 0.24)
        p = Vector((C.x + rr * math.cos(a_), rr * math.sin(a_), TOP + 0.58 + rnd.uniform(0, 0.25) * (1 - rr / 0.3)))
        o = L.sphere(f"pile{i}", 0.08, p, fm, (0.35, 1.0, 0.1), 16, 8)
        o.rotation_euler = (rnd.uniform(0, 3), rnd.uniform(0, 3), rnd.uniform(0, 3))
        L.pop_in(o, f("g02", 1.6 + i * 0.05), dur=6)
        L.visible(o, 1, f("g03"))
    L.cam(f("g02"), (0.15, -3.7, 1.4), (C.x - 0.1, 0, 1.15))
    L.cam(f("g02", 2.4), (0.2, -3.3, 1.45), (C.x - 0.05, 0, 1.2))

    # ---------------- g03: three leather pieces, stitched, packed
    piece = L.sphere("pc", 0.33, C, leather)
    p1, rest = L.split(piece, C + Vector((-0.11, 0, 0)), (1, 0, 0), leather)
    p2, p3 = L.split(rest, C + Vector((0.11, 0, 0)), (1, 0, 0), leather)
    starts = [(p1, Vector((-1.3, 0, 0.3))), (p2, Vector((0, 0, 1.4))), (p3, Vector((1.3, 0, 0.3)))]
    for k, (pc, off) in enumerate(starts):
        t0 = f("g03", 0.25 + 0.6 * k)
        L.loc(pc, t0 - 1, C + off)
        L.loc(pc, t0 + 9, C)
        L.visible(pc, f("g03"), f("g04", 0.5))
    st = [L.torus(f"stitch{k}", math.sqrt(0.33 ** 2 - 0.11 ** 2) + 0.003, 0.012, C + Vector((x, 0, 0)),
                  L.mat("stitchm", "#FFF8E6", 0.4), (0, math.radians(90), 0)) for k, x in enumerate((-0.11, 0.11))]
    for k, s in enumerate(st):
        L.pop_in(s, f("g03", 1.9 + 0.2 * k), dur=6)
        L.visible(s, f("g03"), f("g04", 0.5))
    cs.location = (C.x - 0.11, -0.25, C.z + 0.22)
    for o in [p1, p2, p3] + st:
        L.pop_out(o, f("g04", 0.2), 6)
    L.cam(f("g03"), (0.25, -2.8, 1.3), (C.x, 0, C.z))
    L.cam(f("g04", 0.2), (0.4, -2.6, 1.32), (C.x, 0, C.z))

    # ---------------- g04: solid ball of tree sap
    gutta = L.mat("gutta", "#4B2A18", 0.3, coat=0.4)
    gcut = L.mat("guttacut", "#6E3F22", 0.6, coat=0)
    gb = L.sphere("gutta", 0.33, C, gutta)
    ga, gbb = L.split(gb, C, (1, 0, 0), gcut)
    for o in (ga, gbb):
        L.loc(o, f("g04", 0.1), C + Vector((0, 0, 1.2)))
        L.loc(o, f("g04", 0.5), C)
        L.visible(o, f("g04"), f("g05", 0.15))
    gl = f("g04", 1.1)
    L.laser("laser2", gl, (C.x, 0, C.z), 1.0, 0.9)
    for half, sx in ((ga, -1), (gbb, 1)):
        L.loc(half, gl + 11, C)
        L.loc(half, gl + 22, C + Vector((sx * 0.38, 0, 0)))
        L.rot(half, gl + 11, (0, 0, 0))
        L.rot(half, gl + 22, (0, 0, sx * math.radians(30)))
    trunk = L.cyl("trunk", 0.16, 1.6, (-0.9, 1.6, 0.8), L.mat("trunk", "#7A4A25", 0.6))
    crown_ = L.sphere("canopy", 0.75, (-0.9, 1.6, 1.9), L.mat("leaf", "#2FAE4E", 0.5, coat=0.1))
    tree = L.join("tree", [trunk, crown_])
    L.pop_in(tree, f("g04", 1.6), dur=8)
    L.visible(tree, f("g04"), f("g05"))
    sap = L.sphere("sap", 0.07, (-0.65, 1.25, 1.35), L.mat("sapm", "#F2A51A", 0.15, coat=0.8, trans=0.3), (0.8, 0.8, 1.1))
    L.loc(sap, f("g04", 2.0), (-0.65, 1.25, 1.35))
    L.loc(sap, f("g04", 2.6), (-0.65, 1.25, 1.2))
    L.loc(sap, f("g04", 3.1), (-0.65, 1.25, 0.1))
    L.visible(sap, f("g04", 1.9), f("g05"))
    L.cam(f("g04"), (0.35, -3.3, 1.4), (C.x - 0.15, 0, C.z))
    L.cam(f("g05"), (0.2, -3.0, 1.35), (C.x - 0.1, 0, C.z))

    # ---------------- g05: rubber core wrapped in rubber thread
    shell_m = L.mat("shell", "#E6E6E0", 0.3, coat=0.5)
    sh = L.sphere("haskell", 0.33, C, shell_m)
    sa, sb = L.split(sh, C, (1, 0, 0), L.mat("shellcut", "#E9E3D2", 0.6, coat=0))
    hl = f("g05", 0.35)
    L.laser("laser3", hl, (C.x, 0, C.z), 1.0, 0.9)
    for half, sx in ((sa, -1), (sb, 1)):
        L.loc(half, hl + 11, C)
        L.loc(half, hl + 24, C + Vector((sx * 0.62, 0.05, 0)))
        L.rot(half, hl + 11, (0, 0, 0))
        L.rot(half, hl + 24, (0, 0, sx * math.radians(40)))
        L.visible(half, f("g05"), f("g06"))
        L.pop_in(half, f("g05"), dur=6)
    core = L.sphere("core", 0.15, C, L.mat("corem", "#E5333B", 0.35, coat=0.5))
    L.visible(core, f("g05"), f("g06"))
    L.marker("core", (C.x, -0.16, C.z + 0.02))
    thr_m = L.mat("thread", "#EADBB4", 0.5, coat=0.1)
    nthr = 30
    t_a, t_b = tl.s("g05", 1.2), max(tl.s("g05", 2.0), tl.e("g05"))
    for i in range(nthr):
        R = 0.16 + 0.14 * i / nthr
        o = L.torus(f"thr{i}", R, 0.012, C, thr_m,
                    (rnd.uniform(0, math.pi), rnd.uniform(0, math.pi), rnd.uniform(0, math.pi)), 48, 6)
        fi = L.fr(t_a + (t_b - t_a) * i / nthr)
        L.pop_in(o, fi, dur=4)
        L.visible(o, f("g05"), f("g06"))
    L.cam(f("g05", 0.8), (0.15, -2.7, 1.3), (C.x, 0, C.z))
    L.cam(f("g06"), (0.3, -2.5, 1.3), (C.x, 0, C.z))

    # ---------------- g06: nicked balls fly better
    nb = L.sphere("nicked", 0.33, C, shell_m)
    scuffs = L.discs("scuffs", (0, 0, 0), [p for p in L.ico_points(0.33, 2) if rnd.random() < 0.12], 0.035,
                     L.mat("scuff", "#5E5E68", 0.8, coat=0))
    scuffs.location = C
    nick = L.join("nickball", [nb])
    L.pop_in(nick, f("g06"), dur=6)
    L.visible(nick, f("g06"), f("g07"))
    L.visible(scuffs, f("g06", 0.9), f("g07"))
    for o in (nick, scuffs):
        L.rot(o, f("g06"), (0, 0, 0))
        L.rot(o, f("g06", 1.6), (0.2, 0.0, 1.4))
    fly = L.fr(tl.word("g06", -2))
    for o in (nick, scuffs):
        L.loc(o, fly, o.location.copy())
        L.loc(o, fly + 14, o.location + Vector((2.5, 3.0, 2.2)))
    L.cam(f("g06"), (0.25, -2.6, 1.3), (C.x, 0, C.z))
    L.cam(fly, (0.3, -2.5, 1.32), (C.x, 0, C.z))

    # ---------------- g07: dimples on purpose
    db = L.sphere("dimball", 0.33, C, shell_m)
    pts = L.ico_points(0.33, 3)
    groups = [[], [], [], []]
    for p in pts:
        groups[min(3, int((p.z + 0.33) / 0.66 * 4))].append(p)
    dm = L.mat("dimple", "#8D93A3", 0.55, coat=0.1)
    dobjs = []
    for g, ps in enumerate(groups):
        o = L.discs(f"dimples{g}", (0, 0, 0), ps, 0.022, dm)
        o.location = C
        dobjs.append(o)
    L.pop_in(db, f("g07"), dur=6)
    t_on = tl.s("g07", 1.0)
    L.visible(db, f("g07"), f("g08"))
    L.visible(db, f("g09"))
    for g, o in enumerate(dobjs):
        L.visible(o, L.fr(t_on + 0.35 * g), f("g08"))
        L.visible(o, f("g09"))
    for o in [db] + dobjs:
        L.rot(o, f("g07"), (0, 0, 0))
        L.rot(o, f("g08"), (0.3, 0, 2.2))
        L.rot(o, tl.frames, (0.4, 0, 4.5))
    L.cam(f("g07"), (0.25, -2.7, 1.32), (C.x, 0, C.z))
    L.cam(f("g08") - 1, (0.1, -2.3, 1.3), (C.x, 0, C.z), 40)

    # ---------------- g08: the race (side view on the grass)
    smooth = L.sphere("smooth", 0.2, (-2.0, 0.8, 0.22), shell_m)
    dim2 = L.sphere("dim2", 0.2, (-2.0, -0.4, 0.22), shell_m)
    dd = L.discs("dim2d", (0, 0, 0), L.ico_points(0.2, 2), 0.02, dm)
    dd.location = (-2.0, -0.4, 0.22)
    L.parent(dd, dim2)
    t0 = f("g08", 0.3)
    p_s = L.arc_path((-2.0, 0.8, 0.22), (0.5, 0.8, 0.2), 1.6)
    p_d = L.arc_path((-2.0, -0.4, 0.22), (3.0, -0.4, 0.2), 2.6)
    L.follow(smooth, p_s, t0, t0 + 33)
    L.follow(dim2, p_d, t0, t0 + 54)
    for o in (smooth, dim2):
        L.visible(o, f("g08"), f("g09"))
    trail_m = L.mat("trail", "#FFFFFF", 0.3, emit=2.0)
    for path, t1, nm in ((p_s, 33, "ts"), (p_d, 54, "td")):
        for i in range(0, len(path), 2):
            o = L.sphere(f"{nm}{i}", 0.045, path[i], trail_m, seg=12, rings=6)
            L.visible(o, t0 + round(t1 * i / (len(path) - 1)), f("g09"))
    for x, y, c in ((0.5, 0.8, "#FF9F1C"), (3.0, -0.4, "#FF3B5C")):
        flagp = L.cyl(f"fp{x}", 0.02, 0.9, (x, y + 0.3, 0.45), L.mat("pole", "#FFFFFF", 0.3))
        fl = L.box(f"fl{x}", (0.35, 0.02, 0.22), (x + 0.17, y + 0.3, 0.8), L.mat(f"flag{c}", c, 0.4))
        for o in (flagp, fl):
            L.visible(o, f("g08"), f("g09"))
    L.marker("far", (3.0, -0.4, 0.3))
    L.cam(f("g08"), (0.6, -9.5, 2.0), (0.6, 0, 1.2), 28)
    L.cam(f("g09") - 1, (0.9, -9.3, 2.0), (0.9, 0, 1.2), 28)

    # ---------------- g09: guess the number
    qm = L.mat("qmark", "#FFD21F", 0.3, coat=0.5, emit=0.3)
    for i, (x, z) in enumerate(((-0.25, 1.95), (0.85, 1.75), (0.55, 2.1))):
        q = L.text3d(f"q{i}", "?", (x, -0.1, z), 0.45, qm)
        L.pop_in(q, f("g09", 0.3 + 0.25 * i), (1, 1, 1), 8)
        L.rot(q, f("g09"), (math.radians(90), 0, -0.3))
        L.rot(q, tl.frames, (math.radians(90), 0, 0.3))
        L.visible(q, f("g09"))
    L.arms(ch, f("g09"), 15, 20)
    L.arms(ch, f("g09", 0.8), 15, 140)
    L.tilt_head(ch, f("g09"), 0)
    L.tilt_head(ch, f("g09", 0.8), 12)
    L.mouth(ch, f("g09"), True)
    L.cam(f("g09"), (0.0, -4.3, 1.45), (0.0, 0, 1.25), 40)
    L.cam(tl.frames, (0.05, -3.8, 1.4), (0.0, 0, 1.25))
