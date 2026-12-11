"""Shared toolkit for CuriosityPop scenes (Blender 4.2, run headless).

Look: glossy toy-like primitives, bright colours, a pink laser slice, a small round-bodied narrator.
Axes: Z up, the camera looks toward +Y, so -Y faces the viewer.
"""
import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

FPS = 30
_MATS = {}


# ---------------------------------------------------------------- timeline
class Timeline:
    """Seconds of each script line, from the voice timing."""

    def __init__(self, timing):
        self.dur = timing["dur"]
        self.lines = {l["id"]: l for l in timing["lines"]}
        self.words = {l["id"]: l["words"] for l in timing["lines"]}

    def s(self, lid, plus=0.0):
        return self.lines[lid]["start"] + plus

    def e(self, lid, plus=0.0):
        return self.lines[lid]["end"] + plus

    def word(self, lid, i):
        """start second of word i of a line (negative i counts from the end)"""
        return self.words[lid][i][1]

    def f(self, lid, plus=0.0):
        return fr(self.s(lid, plus))

    def fe(self, lid, plus=0.0):
        return fr(self.e(lid, plus))

    @property
    def frames(self):
        return int(math.ceil(self.dur * FPS))


def fr(sec):
    return int(round(sec * FPS)) + 1


# ---------------------------------------------------------------- scene
def setup(scale=1.0, samples=24, step=1):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.04
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 2
    sc.cycles.glossy_bounces = 2
    sc.cycles.transmission_bounces = 6
    sc.cycles.transparent_max_bounces = 8
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 1.0
    sc.render.resolution_x = int(1080 * scale)
    sc.render.resolution_y = int(1920 * scale)
    sc.render.resolution_percentage = 100
    sc.render.fps = FPS
    sc.frame_step = step
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.45
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = -0.45
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGB"
    sc.render.image_settings.compression = 15
    sc.render.threads_mode = "AUTO"
    # soft glow on bright things (laser, screens, rings)
    sc.use_nodes = True
    nt = sc.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    rl = nt.nodes.new("CompositorNodeRLayers")
    gl = nt.nodes.new("CompositorNodeGlare")
    gl.glare_type = "FOG_GLOW"
    gl.quality = "MEDIUM"
    gl.threshold = 1.2
    gl.size = 7
    gl.mix = -0.55
    co = nt.nodes.new("CompositorNodeComposite")
    nt.links.new(rl.outputs["Image"], gl.inputs["Image"])
    nt.links.new(gl.outputs["Image"], co.inputs["Image"])
    return sc


def world(color, strength=0.6):
    w = bpy.data.worlds.new("World")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*color, 1)
    bg.inputs["Strength"].default_value = strength


def hexc(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((v + 0.055) / 1.055) ** 2.4 if v > 0.04045 else v / 12.92 for v in c)


def mat(name, color, rough=0.35, metal=0.0, coat=0.25, emit=0.0, alpha=1.0, trans=0.0, ior=1.45):
    key = name
    if key in _MATS:
        return _MATS[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    col = hexc(color) if isinstance(color, str) else color
    p.inputs["Base Color"].default_value = (*col, 1)
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = 0.15
    p.inputs["Emission Color"].default_value = (*col, 1)
    if emit:
        p.inputs["Emission Strength"].default_value = emit
    if trans:
        p.inputs["Transmission Weight"].default_value = trans
        p.inputs["IOR"].default_value = ior
    if alpha < 1:
        p.inputs["Alpha"].default_value = alpha
        try:
            m.blend_method = "BLEND"
        except Exception:
            pass
    _MATS[key] = m
    return m


def emit_key(m, frame, strength):
    s = m.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"]
    s.default_value = strength
    s.keyframe_insert("default_value", frame=frame)


def alpha_key(m, frame, a):
    s = m.node_tree.nodes["Principled BSDF"].inputs["Alpha"]
    s.default_value = a
    s.keyframe_insert("default_value", frame=frame)


def color_key(m, frame, color):
    s = m.node_tree.nodes["Principled BSDF"].inputs["Base Color"]
    s.default_value = (*hexc(color), 1)
    s.keyframe_insert("default_value", frame=frame)


def checker_mat(name, c1, c2, scale=6.0, rough=0.4):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    ck = nt.nodes.new("ShaderNodeTexChecker")
    ck.inputs["Color1"].default_value = (*hexc(c1), 1)
    ck.inputs["Color2"].default_value = (*hexc(c2), 1)
    ck.inputs["Scale"].default_value = scale
    nt.links.new(ck.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = rough
    return m


def stripes_mat(name, c1, c2, scale=8.0, rough=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    p = nt.nodes["Principled BSDF"]
    wv = nt.nodes.new("ShaderNodeTexWave")
    wv.inputs["Scale"].default_value = scale
    wv.inputs["Distortion"].default_value = 0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = (*hexc(c1), 1)
    ramp.color_ramp.elements[1].position = 0.5
    ramp.color_ramp.elements[1].color = (*hexc(c2), 1)
    nt.links.new(wv.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], p.inputs["Base Color"])
    p.inputs["Roughness"].default_value = rough
    return m


# ---------------------------------------------------------------- objects
def _finish(o, m, smooth=True):
    if m is not None:
        if isinstance(m, (list, tuple)):
            for mm in m:
                o.data.materials.append(mm)
        else:
            o.data.materials.append(m)
    if smooth and o.type == "MESH":
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def _upd():
    """refresh world matrices (new objects keep an identity matrix_world until the depsgraph updates)"""
    bpy.context.view_layer.update()


def _new_mesh_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def sphere(name, r, loc=(0, 0, 0), m=None, scale=(1, 1, 1), seg=48, rings=24):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    o = _new_mesh_obj(name, bm)
    o.location = loc
    o.scale = scale
    return _finish(o, m)


def capsule(name, r, h, loc=(0, 0, 0), m=None, rot=(0, 0, 0)):
    """rounded pill: h is the length of the straight part (total length h + 2r)"""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=r)
    for v in bm.verts:
        v.co.z += h / 2 if v.co.z > 1e-6 else (-h / 2 if v.co.z < -1e-6 else 0)
    o = _new_mesh_obj(name, bm)
    o.location = loc
    o.rotation_euler = rot
    return _finish(o, m)


def cyl(name, r, depth, loc=(0, 0, 0), m=None, rot=(0, 0, 0), verts=64, r2=None, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r,
                          radius2=r if r2 is None else r2, depth=depth)
    o = _new_mesh_obj(name, bm)
    o.location = loc
    o.rotation_euler = rot
    _finish(o, m)
    if bevel:
        bev(o, bevel, angle=True)
    return o


def box(name, size, loc=(0, 0, 0), m=None, rot=(0, 0, 0), bevel=0.0, segs=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    o = _new_mesh_obj(name, bm)
    o.location = loc
    o.rotation_euler = rot
    _finish(o, m, smooth=bool(bevel))
    if bevel:
        bev(o, bevel, segs)
    return o


def bev(o, w, segs=3, angle=False):
    md = o.modifiers.new("bevel", "BEVEL")
    md.width = w
    md.segments = segs
    md.limit_method = "ANGLE"
    md.harden_normals = False
    return md


def torus(name, R, r, loc=(0, 0, 0), m=None, rot=(0, 0, 0), seg=64, mseg=16):
    bm = bmesh.new()
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for j in range(mseg):
            b = 2 * math.pi * j / mseg
            bm.verts.new(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
    bm.verts.ensure_lookup_table()
    for i in range(seg):
        for j in range(mseg):
            a = i * mseg + j
            b = ((i + 1) % seg) * mseg + j
            c = ((i + 1) % seg) * mseg + (j + 1) % mseg
            d = i * mseg + (j + 1) % mseg
            bm.faces.new((bm.verts[a], bm.verts[b], bm.verts[c], bm.verts[d]))
    o = _new_mesh_obj(name, bm)
    o.location = loc
    o.rotation_euler = rot
    return _finish(o, m)


def tube(name, pts, radius, m=None, res=12):
    """a round pipe along points (poly bezier, smooth)"""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 6
    cu.use_fill_caps = True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    sp.resolution_u = res
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    if m is not None:
        o.data.materials.append(m)
    return o


def to_mesh(o):
    """apply modifiers / convert curve -> a real mesh object (needed before splitting)"""
    _upd()
    dg = bpy.context.evaluated_depsgraph_get()
    ev = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    n = bpy.data.objects.new(o.name + "_m", me)
    bpy.context.scene.collection.objects.link(n)
    n.matrix_world = o.matrix_world.copy()
    bpy.data.objects.remove(o)
    n.name = n.name.replace("_m", "")
    return n


def join(name, objs, pivot=None):
    """merge several mesh objects into one (keeps materials); origin at the bbox centre or pivot"""
    _upd()
    objs = [to_mesh(o) if (o.type != "MESH" or o.modifiers) else o for o in objs]
    bm = bmesh.new()
    mats = []
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        offs = len(mats)
        for mm in o.data.materials:
            mats.append(mm)
        for p in me.polygons:
            p.material_index += offs
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    for o in objs:
        bpy.data.objects.remove(o)
    vs = [v.co for v in bm.verts]
    c = Vector(pivot) if pivot is not None else (Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))) +
                                                Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))) / 2
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=-c)
    o = _new_mesh_obj(name, bm)
    o.location = c
    for mm in mats:
        o.data.materials.append(mm)
    return o


def split(o, co, no, cap):
    """cut a mesh object with a plane; returns (behind, front) halves, each with a filled cut face.
    'front' is the side the normal points to."""
    _upd()
    o = to_mesh(o) if (o.type != "MESH" or o.modifiers) else o
    mw = o.matrix_world.copy()
    inv = mw.inverted()
    lco = inv @ Vector(co)
    lno = (mw.to_3x3().transposed() @ Vector(no)).normalized()
    out = []
    for keep_front in (False, True):
        me = o.data.copy()
        bm = bmesh.new()
        bm.from_mesh(me)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        res = bmesh.ops.bisect_plane(bm, geom=geom, plane_co=lco, plane_no=lno,
                                     clear_inner=keep_front, clear_outer=not keep_front)
        edges = [e for e in res["geom_cut"] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            try:
                f = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges,
                                            normal=(-lno if keep_front else lno))
                cap_i = len(o.data.materials)
                for face in f["geom"]:
                    if isinstance(face, bmesh.types.BMFace):
                        face.material_index = cap_i
                        face.smooth = False
            except Exception as ex:  # noqa
                print("cap fill failed", o.name, ex)
        nm = bpy.data.meshes.new(o.name + ("_f" if keep_front else "_b"))
        bm.to_mesh(nm)
        bm.free()
        bpy.data.meshes.remove(me)
        n = bpy.data.objects.new(nm.name, nm)
        bpy.context.scene.collection.objects.link(n)
        n.matrix_world = mw
        for mm in o.data.materials:
            n.data.materials.append(mm)
        n.data.materials.append(cap)
        out.append(n)
    bpy.data.objects.remove(o)
    return out[0], out[1]


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    if parent:
        e.parent = parent
    return e


def parent(child, par, keep=True):
    _upd()
    mw = child.matrix_world.copy()
    child.parent = par
    if keep:
        child.matrix_parent_inverse = par.matrix_world.inverted()
        child.matrix_world = mw
    return child


def marker(name, loc=(0, 0, 0), par=None):
    """an invisible point whose screen position is exported for 2D circles and arrows"""
    e = empty("mk_" + name, loc)
    if par:
        e.parent = par
    return e


# ---------------------------------------------------------------- animation
def key(o, path, frame, value, interp=None):
    setattr(o, path, value)
    o.keyframe_insert(path, frame=frame)
    if interp and o.animation_data and o.animation_data.action:
        for fc in o.animation_data.action.fcurves:
            if fc.data_path == path:
                for kp in fc.keyframe_points:
                    if int(kp.co.x) == int(frame):
                        kp.interpolation = interp


def loc(o, frame, v, interp=None):
    key(o, "location", frame, Vector(v), interp)


def rot(o, frame, v, interp=None):
    key(o, "rotation_euler", frame, Euler(v), interp)


def scl(o, frame, v, interp=None):
    if isinstance(v, (int, float)):
        v = (v, v, v)
    key(o, "scale", frame, Vector(v), interp)


def linear(o):
    if o.animation_data and o.animation_data.action:
        for fc in o.animation_data.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "LINEAR"


def visible(o, on, off=None):
    """hide outside [on, off); keyed render + viewport visibility"""
    for ob in [o] + list(o.children_recursive):
        keyed = bool(ob.animation_data and ob.animation_data.action and
                     any(fc.data_path == "hide_render" for fc in ob.animation_data.action.fcurves))
        if on > 1 and not keyed:
            ob.hide_render = True
            ob.keyframe_insert("hide_render", frame=1)
        ob.hide_render = False
        ob.keyframe_insert("hide_render", frame=max(1, on))
        if off is not None:
            ob.hide_render = True
            ob.keyframe_insert("hide_render", frame=off)


def pop_in(o, frame, size=None, dur=8):
    s = Vector(size) if size is not None else o.scale.copy()
    scl(o, frame - 1, 0.001)
    scl(o, frame + int(dur * 0.6), s * 1.15)
    scl(o, frame + dur, s)


def pop_out(o, frame, dur=6):
    s = o.scale.copy()
    scl(o, frame, s)
    scl(o, frame + dur, 0.001)


def shake(o, f0, f1, amp=0.03, every=2, path="location"):
    base = Vector(getattr(o, path)[:])
    rnd = random.Random(hash(o.name) & 0xffff)
    key(o, path, f0, base)
    for f in range(f0 + every, f1, every):
        v = base + Vector((rnd.uniform(-amp, amp), rnd.uniform(-amp, amp), rnd.uniform(-amp, amp) * 0.5))
        key(o, path, f, v if path != "rotation_euler" else Euler(v))
    key(o, path, f1, base if path != "rotation_euler" else Euler(base))


# ---------------------------------------------------------------- camera / light
_CAM = {}


def camera(lens=40):
    c = bpy.data.cameras.new("Cam")
    c.lens = lens
    c.sensor_fit = "VERTICAL"
    c.sensor_height = 36
    c.clip_start = 0.01
    o = bpy.data.objects.new("Cam", c)
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    tgt = empty("CamTarget")
    con = o.constraints.new("TRACK_TO")
    con.target = tgt
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    _CAM["o"], _CAM["t"] = o, tgt
    return o


def cam(frame, at, look, lens=None, interp=None):
    loc(_CAM["o"], frame, at, interp)
    loc(_CAM["t"], frame, look, interp)
    if lens:
        _CAM["o"].data.lens = lens
        _CAM["o"].data.keyframe_insert("lens", frame=frame)
        ad = _CAM["o"].data.animation_data
        for fc in ad.action.fcurves:
            for kp in fc.keyframe_points:
                kp.interpolation = "CONSTANT"


def cam_hold(f0, f1, at, look, drift=(0.0, 0.0, 0.0), lens=None):
    """a held shot that creeps slowly (keeps the picture alive)"""
    cam(f0, at, look, lens)
    cam(f1, tuple(a + d for a, d in zip(at, drift)), look, lens)


def area(name, loc_, look, power, size=2.0, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, "AREA")
    l.energy = power
    l.size = size
    l.color = color
    o = bpy.data.objects.new(name, l)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc_
    d = Vector(look) - Vector(loc_)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return o


def point(name, loc_, power, color=(1, 1, 1), radius=0.1):
    l = bpy.data.lights.new(name, "POINT")
    l.energy = power
    l.color = color
    l.shadow_soft_size = radius
    o = bpy.data.objects.new(name, l)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc_
    return o


def light_key(lo, frame, power):
    lo.data.energy = power
    lo.data.keyframe_insert("energy", frame=frame)


def studio(center=(0, 0, 1.2), key_power=900, fill=350, rim=500):
    cx, cy, cz = center
    key_power, fill, rim = key_power * 0.65, fill * 0.65, rim * 0.65
    area("Key", (cx - 3.0, cy - 4.0, cz + 4.0), center, key_power, 4.0)
    area("Fill", (cx + 4.0, cy - 3.0, cz + 1.5), center, fill, 5.0, (0.9, 0.95, 1.0))
    area("Rim", (cx + 1.0, cy + 3.5, cz + 3.5), center, rim, 3.0, (1.0, 0.95, 0.9))


def room(wall, floor, wall_mat=None, floor_mat=None, y=4.0, width=30):
    f = box("Floor", (width, 30, 0.2), (0, 5, -0.1), floor_mat or mat("floor", floor, 0.55, coat=0.1))
    w = box("Wall", (width, 0.2, 20), (0, y, 10), wall_mat or mat("wall", wall, 0.6, coat=0.0))
    return f, w


# ---------------------------------------------------------------- narrator
def character(name, at=(0, 0, 0), shirt="#F5B21B", pants="#2453C8", skin="#F2D3B3", hair="#2A1A14", scale=1.0):
    """the round toy narrator, built around its own root. Returns dict with root, head, arm pivots, mouth."""
    root = empty(name, at)
    ms, mp, mk, mh = mat("shirt_" + shirt, shirt, 0.3, coat=0.5), mat("pants_" + pants, pants, 0.35, coat=0.4), \
        mat("skin", skin, 0.45, coat=0.2), mat("hair", hair, 0.35, coat=0.6)
    black = mat("eye", "#111111", 0.2, coat=0.8)
    red = mat("nose", "#E02020", 0.25, coat=0.6)

    def put(o, par):
        o.parent = par
        return o

    for sx in (-0.11, 0.11):
        put(capsule(name + "_leg", 0.075, 0.42, (sx, 0, 0.29), mp), root)
    put(capsule(name + "_body", 0.2, 0.36, (0, 0, 0.88), ms), root)
    hp = put(empty(name + "_headpiv", (0, 0, 1.2)), root)
    HZ = 1.2
    put(sphere(name + "_head", 0.2, (0, 0, 1.42 - HZ), mk), hp)
    put(sphere(name + "_hair", 0.205, (0, 0.02, 1.47 - HZ), mh, (1, 1, 0.75)), hp)
    for sx in (-0.07, 0.07):
        put(sphere(name + "_eye", 0.028, (sx, -0.185, 1.45 - HZ), black), hp)
    put(sphere(name + "_nose", 0.035, (0, -0.2, 1.39 - HZ), red), hp)
    mouth = put(sphere(name + "_mouth", 0.03, (0, -0.19, 1.31 - HZ), black, (1.0, 0.5, 0.3)), hp)
    arms_ = []
    for side, sx in (("L", -0.24), ("R", 0.24)):
        piv = put(empty(f"{name}_arm{side}", (sx, 0, 1.1)), root)
        put(capsule(f"{name}_arm{side}_m", 0.06, 0.38, (0, 0, 0.84 - 1.1), ms), piv)
        arms_.append(piv)
    root.scale = (scale, scale, scale)
    return {"root": root, "armL": arms_[0], "armR": arms_[1], "mouth": mouth, "head": hp}


def arms(ch, frame, left, right):
    """angles in degrees: 0 = hanging down, 150 = straight up (outward)"""
    rot(ch["armL"], frame, (0, math.radians(left), 0))
    rot(ch["armR"], frame, (0, math.radians(-right), 0))


def mouth(ch, frame, open_=True):
    scl(ch["mouth"], frame, (1.0, 0.5, 1.3) if open_ else (1.3, 0.5, 0.35))


def talk(ch, f0, f1, every=4):
    o = True
    for f in range(f0, f1, every):
        mouth(ch, f, o)
        o = not o
    mouth(ch, f1, False)


def jump(ch, frame, h=0.3, dur=12):
    r = ch["root"]
    base = r.location.copy()
    loc(r, frame, base)
    loc(r, frame + dur // 2, base + Vector((0, 0, h)))
    loc(r, frame + dur, base)


def tilt_head(ch, frame, deg):
    rot(ch["head"], frame, (0, math.radians(deg), 0))


# ---------------------------------------------------------------- effects
def laser(name, frame, center, height, depth, axis="x", dur=10, color="#FF2E9A"):
    """pink glowing slice that sweeps down through an object (cut plane normal = axis)"""
    m = mat(name + "_mat", color, 0.2, emit=25.0, coat=0)
    cx, cy, cz = center
    if axis == "x":
        sheet = box(name, (0.012, depth, height), (cx, cy, cz + height / 2), m)
    else:  # cut plane normal = y
        sheet = box(name, (depth, 0.012, height), (cx, cy, cz + height / 2), m)
    sheet.scale = (1, 1, 0.001)
    # grow from the top down, then thin out
    top = cz + height / 2
    loc(sheet, frame, (cx, cy, top))
    scl(sheet, frame, (1, 1, 0.001))
    loc(sheet, frame + dur, (cx, cy, cz))
    scl(sheet, frame + dur, (1, 1, 1.0))
    scl(sheet, frame + dur + 6, (1, 1, 1.0))
    scl(sheet, frame + dur + 12, (0.001, 1, 1.0))
    edge = point(name + "_glow", (cx, cy - 0.4, top), 0.0, hexc(color)[:3], 0.05)
    light_key(edge, frame - 1, 0.0)
    light_key(edge, frame + 2, 45.0)
    loc(edge, frame, (cx, cy - 0.4, top))
    loc(edge, frame + dur, (cx, cy - 0.4, cz - height / 2))
    light_key(edge, frame + dur + 4, 45.0)
    light_key(edge, frame + dur + 12, 0.0)
    visible(sheet, frame, frame + dur + 13)
    return sheet


def burst(name, n, origin, f0, life, m, size=0.05, speed=2.5, up=1.5, gravity=-4.0, shape="sphere",
          drag=0.0, spread=1.0, seed=1, floor=None, sizes=None):
    """simple ballistic particles, keyed every 2 frames"""
    rnd = random.Random(seed)
    objs = []
    for i in range(n):
        if shape == "feather":
            o = sphere(f"{name}{i}", size, origin, m, (0.35, 1.0, 0.08), seg=16, rings=8)
        elif shape == "shard":
            o = box(f"{name}{i}", (size, size * 0.6, size * 0.15), origin, m)
        else:
            s = sizes[i] if sizes else size * rnd.uniform(0.7, 1.3)
            o = sphere(f"{name}{i}", s, origin, m, seg=16, rings=8)
        v = Vector((rnd.uniform(-1, 1) * spread, rnd.uniform(-1, 0.3) * spread, rnd.uniform(0.2, 1.0) * up)).normalized() * speed * rnd.uniform(0.6, 1.2)
        v.z += up * rnd.uniform(0.3, 1.0)
        spin = Vector((rnd.uniform(-8, 8), rnd.uniform(-8, 8), rnd.uniform(-8, 8)))
        p = Vector(origin)
        o.location = p
        for k in range(0, life + 1, 2):
            t = k / FPS
            damp = math.exp(-drag * t)
            pos = p + v * ((1 - damp) / drag if drag else t) + Vector((0, 0, 0.5 * gravity * t * t))
            if floor is not None and pos.z < floor:
                pos.z = floor
            loc(o, f0 + k, pos, "LINEAR")
            rot(o, f0 + k, (spin * t).to_tuple(), "LINEAR")
        visible(o, f0, f0 + life + 1)
        objs.append(o)
    return objs


def rings(name, origin, f0, count, every, r_max, color, rot_=(0, 0, 0), life=24, thick=0.025, emit=8.0, f_end=None):
    """expanding glowing rings (radio pulses, fields)"""
    objs = []
    for i in range(count):
        f = f0 + i * every
        if f_end is not None and f > f_end:
            break
        m = mat(f"{name}{i}_m", color, 0.3, emit=emit, coat=0)
        o = torus(f"{name}{i}", 1.0, thick, origin, m, rot_, seg=64, mseg=8)
        scl(o, f, 0.05)
        scl(o, f + life, r_max)
        linear(o)
        emit_key(m, f, emit)
        emit_key(m, f + int(life * 0.6), emit)
        emit_key(m, f + life, 0.0)
        visible(o, f, f + life + 1)
        objs.append(o)
    return objs


def stream(name, pts, f0, f1, n, m, size=0.05, travel=20, seed=2, jitter=0.02):
    """drops flowing along a path of points (water in a pipe, a pour)"""
    rnd = random.Random(seed)
    pts = [Vector(p) for p in pts]
    seg = [(pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)]
    total = sum(seg)

    def at(u):
        d = u * total
        for i, s in enumerate(seg):
            if d <= s or i == len(seg) - 1:
                return pts[i].lerp(pts[i + 1], min(1.0, d / s if s else 0))
            d -= s

    objs = []
    span = max(1, f1 - f0)
    for i in range(n):
        start = f0 + int(span * i / n)
        o = sphere(f"{name}{i}", size * rnd.uniform(0.75, 1.25), pts[0], m, seg=16, rings=8)
        off = Vector((rnd.uniform(-jitter, jitter), rnd.uniform(-jitter, jitter), rnd.uniform(-jitter, jitter)))
        for k in range(0, travel + 1, 2):
            loc(o, start + k, at(k / travel) + off, "LINEAR")
        visible(o, start, start + travel + 1)
        objs.append(o)
    return objs


def arc_path(p0, p1, h, n=40):
    p0, p1 = Vector(p0), Vector(p1)
    return [p0.lerp(p1, i / n) + Vector((0, 0, 4 * h * (i / n) * (1 - i / n))) for i in range(n + 1)]


def follow(o, pts, f0, f1):
    n = len(pts) - 1
    for i, p in enumerate(pts):
        loc(o, f0 + round((f1 - f0) * i / n), p, "LINEAR")


# ---------------------------------------------------------------- marker export
def export_markers(frames):
    from bpy_extras.object_utils import world_to_camera_view
    sc = bpy.context.scene
    cam_o = sc.camera
    W, H = 1080, 1920
    mks = [o for o in bpy.data.objects if o.name.startswith("mk_")]
    out = {}
    for f in frames:
        sc.frame_set(f)
        d = {}
        for o in mks:
            p = world_to_camera_view(sc, cam_o, o.matrix_world.translation)
            d[o.name[3:]] = [round(p.x * W, 1), round((1 - p.y) * H, 1), p.z > 0]
        out[f] = d
    return out


def text3d(name, body, loc_=(0, 0, 0), size=0.5, m=None, extrude=0.06, rot_=(math.radians(90), 0, 0)):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = size
    cu.extrude = extrude
    cu.bevel_depth = 0.012
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    o = bpy.data.objects.new(name, cu)
    bpy.context.scene.collection.objects.link(o)
    o.location = loc_
    o.rotation_euler = rot_
    if m is not None:
        o.data.materials.append(m)
    return o


def ico_points(r, subdiv=3):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    pts = [v.co.copy() for v in bm.verts]
    bm.free()
    return pts


def discs(name, center, pts, r_disc, m, lift=0.002, segs=12):
    """small flat discs lying on a sphere surface (dimples, scuffs)"""
    bm = bmesh.new()
    c = Vector(center)
    for p in pts:
        n = p.normalized()
        q = n.to_track_quat("Z", "Y")
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            v = q @ Vector((r_disc * math.cos(a), r_disc * math.sin(a), 0))
            ring.append(bm.verts.new(c + p + n * lift + v))
        bm.faces.new(ring)
    o = _new_mesh_obj(name, bm)
    o.data.materials.append(m)
    return o


def pedestal(name, at=(0, 0, 0), r=0.75, h=0.8, color="#2A6FDB", top="#FFFFFF"):
    base = cyl(name, r, h, (at[0], at[1], at[2] + h / 2), mat(name + "_m", color, 0.35, coat=0.5), bevel=0.04)
    ring = cyl(name + "_top", r * 1.02, 0.06, (at[0], at[1], at[2] + h - 0.02), mat(name + "_t", top, 0.3, coat=0.5), bevel=0.02)
    return [base, ring]
