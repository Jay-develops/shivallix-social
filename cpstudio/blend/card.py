"""Bank card: no battery, a chip and a coil antenna; the reader's field powers it; it answers; only about 4 cm."""
import math

from mathutils import Vector

import bpy

import lib as L

R90 = math.radians(90)


def rrect(cx, cz, w, h, y, r, n=4):
    pts = []
    corners = [(cx + w / 2 - r, cz + h / 2 - r, 0), (cx - w / 2 + r, cz + h / 2 - r, 90),
               (cx - w / 2 + r, cz - h / 2 + r, 180), (cx + w / 2 - r, cz - h / 2 + r, 270)]
    for x0, z0, a0 in corners:
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((x0 + r * math.cos(a), y, z0 + r * math.sin(a)))
    pts.append(pts[0])
    return pts


def battery_x(name, at):
    x, y, z = at
    parts = [L.cyl(name + "_b", 0.09, 0.3, (x, y, z), L.mat("batt", "#36C46B", 0.3, coat=0.5), (0, R90, 0)),
             L.cyl(name + "_n", 0.04, 0.05, (x + 0.17, y, z), L.mat("battnub", "#C9CED6", 0.2, metal=1.0), (0, R90, 0)),
             L.box(name + "_x1", (0.48, 0.03, 0.06), (x + 0.02, y - 0.1, z), L.mat("redx", "#FF2D3D", 0.3, emit=1.5), (0, math.radians(35), 0)),
             L.box(name + "_x2", (0.48, 0.03, 0.06), (x + 0.02, y - 0.1, z), L.mat("redx", "#FF2D3D", 0.3, emit=1.5), (0, math.radians(-35), 0))]
    return L.join(name, parts)


def build(tl):
    f = tl.f
    L.world(L.hexc("#BDEBD2"), 0.35)
    L.room("#D6F5E3", "#BFD9CC", wall_mat=L.checker_mat("mint", "#B5E8CC", "#9FDDBC", 10.0, 0.35))
    L.studio((0, 0, 1.3), 1000, 400, 650)
    L.studio((1.6, 0, 1.1), 600, 250, 400)
    L.camera(40)
    C = Vector((0, 0, 1.3))
    W, H, D = 1.0, 0.63, 0.03

    # ---------------- the card (front layer comes off; inside is the chip and the coil)
    navy = L.mat("cardnavy", "#1E3A8A", 0.25, coat=0.8)
    cutm = L.mat("cardcore", "#F2F2EE", 0.6, coat=0)
    gold = L.mat("chipgold", "#E8B730", 0.2, metal=0.9, coat=0.4)
    body = L.box("cardbody", (W, D, H), C, navy, bevel=0.012)
    stripe = L.box("cardstripe", (W, 0.004, 0.06), (0, -D / 2 - 0.001, C.z - 0.18), L.mat("cardstripe", "#3B82F6", 0.3, coat=0.6))
    contact = L.box("cardcontact", (0.14, 0.006, 0.11), (-0.28, -D / 2 - 0.002, C.z + 0.03), gold, bevel=0.01)
    mag = L.box("cardmag", (W, 0.004, 0.1), (0, D / 2 + 0.001, C.z + 0.18), L.mat("magstripe", "#111111", 0.4))
    card = L.join("card", [body, stripe, contact, mag], pivot=C)
    back, front = L.split(card, C, (0, -1, 0), cutm)
    root = L.empty("card_root", C)
    Y = -0.004
    copper = L.mat("cardcoil", "#D9822B", 0.25, metal=0.9, coat=0.3)
    coils = [L.tube(f"loop{k}", rrect(0, C.z, W - 0.08 - 0.03 * k, H - 0.08 - 0.03 * k, Y, 0.05), 0.006, copper) for k in range(4)]
    die_m = L.mat("die", "#1A1A1F", 0.3, coat=0.6)
    die = L.box("die", (0.07, 0.006, 0.07), (-0.28, Y - 0.002, C.z + 0.03), die_m)
    wires = [L.tube("wire1", [(-0.245, Y, C.z + 0.05), (-0.1, Y, C.z + 0.2), (0.0, Y, C.z + H / 2 - 0.04)], 0.004, copper),
             L.tube("wire2", [(-0.245, Y, C.z + 0.01), (-0.1, Y, C.z - 0.1), (0.0, Y, C.z - H / 2 + 0.04)], 0.004, copper)]
    inside = coils + [die] + wires
    for o in [back, front] + inside:
        L.parent(o, root)
    L.marker("chip", (-0.28, -0.05, C.z + 0.03), root)
    L.marker("coil", (W / 2 - 0.06, -0.05, C.z - 0.1), root)
    for mk in ("mk_chip", "mk_coil"):
        bpy.data.objects[mk].location -= C  # local to the card

    ch = L.character("guy", (-0.95, -0.45, 0), scale=0.9)

    # ---------------- b01: no battery?!
    L.rot(root, 1, (0, 0, math.radians(-25)))
    L.rot(root, f("b01", 1.0), (0, 0, math.radians(25)))
    L.rot(root, f("b02") - 1, (0, 0, 0))
    L.loc(root, 1, C)
    L.loc(root, f("b01", 1.0), C + Vector((0, 0, 0.06)))
    L.loc(root, f("b02") - 1, C)
    bx = battery_x("battx", (0.25, -0.35, 1.85))
    L.pop_in(bx, f("b01", 1.5), dur=8)
    L.visible(bx, f("b01", 1.5), f("b02"))
    L.visible(bx, f("b04", 0.4), f("b05"))
    L.pop_in(bx, f("b04", 0.4), dur=8)
    L.arms(ch, f("b01"), 20, 20)
    L.arms(ch, f("b01", 1.5), 150, 150)
    L.jump(ch, f("b01", 1.5), 0.2, 12)
    L.mouth(ch, f("b01", 1.5), True)
    L.arms(ch, f("b02"), 20, 20)
    L.cam(1, (-0.4, -3.4, 1.5), (-0.3, 0, 1.3), 40)
    L.cam(f("b02") - 1, (-0.15, -3.0, 1.45), (-0.1, 0, 1.3))

    # ---------------- b02: slice it open, here's the chip
    sl = f("b02", 0.2)
    L.laser("laser", sl, (0, -0.02, C.z), H + 0.1, W + 0.1, axis="y")
    for o in inside:
        L.visible(o, sl + 11)
    L.loc(front, sl + 11, front.location.copy())
    L.loc(front, sl + 24, front.location + Vector((0.9, -0.3, 0.7)))
    L.rot(front, sl + 11, (0, 0, 0))
    L.rot(front, sl + 24, (math.radians(-30), 0, math.radians(15)))
    L.pop_out(front, sl + 26, 6)
    L.visible(front, 1, sl + 33)
    L.emit_key(die_m, f("b02", 1.0), 0.0)
    L.cam(f("b02"), (-0.12, -1.6, 1.4), (-0.1, 0, 1.3), 40)
    L.cam(f("b03") - 1, (-0.2, -1.3, 1.36), (-0.2, 0, 1.32))

    # ---------------- b03: a coil of wire all around: the antenna
    L.emit_key(copper, f("b03", 0.6), 0.0)
    L.emit_key(copper, f("b03", 1.0), 5.0)
    L.emit_key(copper, f("b04", 0.2), 5.0)
    L.emit_key(copper, f("b04", 0.6), 0.0)
    L.cam(f("b03"), (0.05, -1.75, 1.38), (0.05, 0, 1.3), 40)
    L.cam(f("b04") - 1, (0.05, -1.9, 1.4), (0.05, 0, 1.3))

    # ---------------- b04: so how, with no battery?
    qm = L.mat("qmark", "#FFD21F", 0.3, coat=0.5, emit=0.3)
    q = L.text3d("q1", "?", (-0.55, -0.35, 1.85), 0.4, qm)
    L.pop_in(q, f("b04", 0.6), (1, 1, 1), 8)
    L.visible(q, f("b04"), f("b05"))
    L.cam(f("b04"), (-0.05, -2.8, 1.55), (-0.05, 0, 1.45), 40)
    L.cam(f("b05") - 1, (0.0, -2.6, 1.55), (0.0, 0, 1.45))

    # ---------------- reader on a table
    RX = 1.6
    L.box("table", (1.4, 0.9, 0.85), (RX, 0.2, 0.425), L.mat("table", "#F4F1EA", 0.35, coat=0.3), bevel=0.02)
    rb = L.box("readerbase", (0.72, 0.46, 0.1), (RX, 0.05, 0.9), L.mat("reader", "#2B2F3A", 0.3, coat=0.7), bevel=0.02)
    scr_m = L.mat("screen", "#1B2233", 0.2, coat=0.8, emit=0.6)
    scr = L.box("readerscreen", (0.5, 0.04, 0.3), (RX, 0.27, 1.1), scr_m, (math.radians(-12), 0, 0), bevel=0.01)
    chk_m = L.mat("check", "#FFFFFF", 0.3, emit=4.0)
    chk = L.join("check", [L.box("ck1", (0.08, 0.01, 0.025), (RX - 0.05, 0.24, 1.08), chk_m, (0, math.radians(-45), 0)),
                           L.box("ck2", (0.16, 0.01, 0.025), (RX + 0.03, 0.24, 1.11), chk_m, (0, math.radians(50), 0))])
    TOPZ = 0.95

    # ---------------- b05: tap it, the reader's field powers the card
    a5 = f("b05")
    L.loc(ch["root"], a5 - 1, (-0.95, -0.45, 0))
    L.loc(ch["root"], a5, (RX - 0.95, -0.45, 0))
    L.arms(ch, a5, 20, 70)
    hover = Vector((RX, -0.02, TOPZ + 0.26))
    L.loc(root, a5, C)
    L.scl(root, a5, 1.0)
    L.rot(root, a5, (0, 0, 0))
    L.loc(root, f("b05", 0.4), hover)
    L.scl(root, f("b05", 0.4), 0.62)
    L.rot(root, f("b05", 0.4), (math.radians(-72), 0, 0))
    L.rings("field", (RX, -0.02, TOPZ + 0.06), f("b05", 0.4), 4, 10, 0.75, "#7DD3FC", (0, 0, 0), 22)
    L.emit_key(copper, f("b05", 1.2), 0.0)
    L.emit_key(copper, f("b05", 1.5), 8.0)
    L.emit_key(die_m, f("b05", 1.5), 0.0)
    L.emit_key(die_m, f("b05", 1.7), 0.0)
    L.color_key(die_m, f("b05", 1.5), "#1A1A1F")
    L.color_key(die_m, f("b05", 1.7), "#FFD21F")
    L.emit_key(die_m, f("b05", 1.8), 6.0)
    L.cam(a5, (RX - 0.3, -2.3, 1.85), (RX - 0.1, 0, 1.05), 40)
    L.cam(f("b06") - 1, (RX - 0.2, -2.0, 1.75), (RX, 0, 1.05))

    # ---------------- b06: the chip answers, paid
    L.rings("reply", hover + Vector((0, 0, 0.02)), f("b06", 0.5), 3, 8, 0.45, "#FFD21F", (0, 0, 0), 16)
    L.color_key(scr_m, f("b06", 1.4), "#1B2233")
    L.color_key(scr_m, f("b06", 1.6), "#22C55E")
    L.emit_key(scr_m, f("b06", 1.6), 2.5)
    L.pop_in(chk, f("b06", 1.6), dur=8)
    L.visible(chk, f("b06", 1.6))
    L.arms(ch, f("b06", 1.6), 150, 150)
    L.jump(ch, f("b06", 1.6), 0.18, 12)
    L.mouth(ch, f("b06", 1.6), True)
    L.emit_key(copper, f("b06", 2.0), 8.0)
    L.emit_key(copper, f("b06", 2.4), 0.6)
    L.emit_key(die_m, f("b06", 2.0), 6.0)
    L.emit_key(die_m, f("b06", 2.4), 0.5)
    L.cam(f("b06"), (RX - 0.15, -1.9, 1.7), (RX, 0, 1.05), 40)
    L.cam(f("b07") - 1, (RX - 0.1, -1.8, 1.68), (RX, 0, 1.05))

    # ---------------- b07: only about 4 cm
    L.loc(root, f("b07"), hover)
    L.loc(root, f("b07", 0.4), hover + Vector((0, 0, 0.12)))
    L.loc(root, f("b07", 1.0), hover)
    L.marker("gap_a", (RX, -0.08, hover.z - 0.04))
    L.marker("gap_b", (RX, -0.08, TOPZ + 0.05))
    L.arms(ch, f("b07"), 20, 70)
    L.mouth(ch, f("b07"), False)
    L.cam(f("b07"), (RX + 0.05, -1.5, 1.25), (RX, 0, 1.05), 40)
    L.cam(f("b08") - 1, (RX + 0.05, -1.45, 1.25), (RX, 0, 1.06))

    # ---------------- b08: short range, hard to listen in from far away
    spy = L.character("spy", (RX + 1.9, 2.6, 0), shirt="#7C3AED", pants="#1F2937", scale=0.9)
    dish = L.cyl("dish", 0.2, 0.08, (RX + 1.6, 2.5, 1.45), L.mat("dish", "#C9CED6", 0.3, metal=0.6), (R90, 0, math.radians(30)), 48, r2=0.03)
    L.visible(spy["root"], f("b08"), f("b09"))
    L.visible(dish, f("b08"), f("b09"))
    L.arms(spy, f("b08"), 20, 120)
    L.rings("leak", hover, f("b08", 0.6), 4, 9, 0.55, "#7DD3FC", (0, 0, 0), 18)
    q2 = L.text3d("q2", "?", (RX + 1.9, 2.5, 1.95), 0.35, L.mat("qgrey", "#9CA3AF", 0.4))
    L.pop_in(q2, f("b08", 1.6), (1, 1, 1), 8)
    L.visible(q2, f("b08", 1.6), f("b09"))
    L.cam(f("b08"), (RX + 0.4, -3.6, 2.0), (RX + 0.7, 1.0, 1.1), 32)
    L.cam(f("b09") - 1, (RX + 0.5, -3.9, 2.05), (RX + 0.75, 1.0, 1.1), 32)

    # ---------------- b09: tap or insert?
    q3 = L.text3d("q3", "?", (RX - 0.95, -0.4, 1.9), 0.38, qm)
    L.pop_in(q3, f("b09", 0.4), (1, 1, 1), 8)
    L.visible(q3, f("b09"))
    L.arms(ch, f("b09"), 20, 20)
    L.arms(ch, f("b09", 0.4), 20, 140)
    L.tilt_head(ch, f("b09", 0.4), 0)
    L.tilt_head(ch, f("b09", 0.9), 12)
    L.cam(f("b09"), (RX - 0.55, -3.0, 1.6), (RX - 0.45, 0, 1.2), 40)
    L.cam(tl.frames, (RX - 0.5, -2.7, 1.55), (RX - 0.42, 0, 1.2))
