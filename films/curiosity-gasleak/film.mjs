// Curiosity Pop, gas leak: why not even switching OFF is safe. Two sets: the kitchen (metres) and the inside of one switch (1 unit = 1 cm of plan, drawn 10x).
import fs from 'fs'; const C = JSON.parse(fs.readFileSync(new URL('./audio/cues.json', import.meta.url))), c = C.cues.map(q => q.s), T = C.dur, w = (i, n) => C.cues[i].words[n].s, PI = Math.PI;
export const FPS = 24, frames = Math.floor(T * FPS);
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lin = (t, a, b) => cl((t - a) / (b - a)), ss = x => x * x * (3 - 2 * x), io = (t, a, b) => ss(lin(t, a, b)), mix = (a, b, k) => a + (b - a) * k, mv = (k, a, b) => a.map((v, i) => mix(v, b[i], k)), n = v => (+v).toFixed(4), r0 = i => { const q = Math.sin(i * 127.1) * 43758.5453; return q - Math.floor(q) };
const orb = ([x, y, z, az, el, d]) => { az *= PI / 180; el *= PI / 180; return [[x + d * Math.sin(az) * Math.cos(el), y - d * Math.cos(az) * Math.cos(el), z + d * Math.sin(el)], [x, y, z]] }, P = v => `(${v.map(n).join(',')})`;
// switch moments: when the contacts part (film seconds)
export const SPARK = w(3, 3), BOOM = w(5, 5) + .2, INSIDE = [c[1] + .55, c[5]];
export const gap = t => t < c[2] ? 0 : t < c[3] ? .16 * io(t, w(2, 1), w(2, 6)) + .1 * io(t, w(2, 6), c[3]) : t < c[4] ? (t < SPARK - .25 ? .26 * (1 - io(t, c[3], SPARK - .3)) : .03 + .2 * lin(t, SPARK - .04, c[4])) : .26 * (.5 - .5 * Math.cos((t - c[4]) * 7));
export const sparkOn = t => (t > SPARK && t < c[4] - .05) || (t > c[4] && t < c[5] && Math.sin((t - c[4]) * 7) > 0 && gap(t) > .01 && gap(t) < .12);
export function pipe(t, { size = [720, 1280], spp = 40 } = {}) { return t >= INSIDE[0] && t < INSIDE[1] ? inside(t, size, spp) : t >= c[8] ? outside(t, size, spp) : kitchen(t, size, spp) }
const tail = (size, spp, cam, tar, ap, foc, exp, bloom, sky, str) => `world(color="${sky}", strength=${str})
camera(${P(cam)}, ${P(tar)}, fov=34, aperture=${n(ap)}, focus=${n(foc)})
render(size=(${size}), spp=${spp}, ground=false, exposure=${exp}, tonemap=aces, bloom=${bloom}, bounces=6)
`;
// ---------- inside the switch: cut open from the side. x = right, z = up, camera looks along +y
function inside(t, size, spp) { const g = gap(t), on = sparkOn(t), f = Math.floor(t * 24), tilt = mix(9, -9, cl(g / .26)); // rocker turns as the contact leaves
  const L = t < c[2] ? mv(io(t, INSIDE[0], c[2] + .2), [0, 0, .1, -24, 16, 7.2], [0, 0, .1, -16, 12, 5.6]) : t < c[3] ? mv(io(t, c[2] + .2, c[3]), [0, 0, .1, -16, 12, 5.6], [.35, 0, -.1, -8, 9, 4.0]) : t < c[4] ? mv(io(t, c[3], SPARK), [.35, 0, -.1, -8, 9, 4.0], [.62, 0, -.18, 6, 8, 2.5]) : mv(io(t, c[4], c[4] + .9), [.62, 0, -.18, 6, 8, 2.5], [.1, 0, .1, 14, 12, 5.4]), [cam, tar] = orb(L), cz = -.34, X = .78;
  let s = `smooth(40)
_open = box(6,3,6) | move(0,-1.5,0)
shell = box(3.3,2.0,2.3) | bevel(all,0.12,segs=5) | cut(box(2.9,1.7,2.1) | move(0,0,0.12)) | cut(_open) | move(0,0,-0.35) | mat("shellw", color="#f3efe6", roughness=0.32, clearcoat=0.5, subsurface=0.15, sss_radius=0.05)
plate = box(4.6,3.2,0.16) | bevel(all,0.05,segs=4) | cut(box(2.5,1.5,1)) | cut(_open) | move(0,0,0.86) | mat("platew", color="#fbf8f1", roughness=0.25, clearcoat=0.7)
rocker = join(box(2.3,1.3,0.34) | bevel(all,0.08,segs=5), box(0.3,0.5,0.75) | bevel(all,0.05,segs=3) | move(0,0,-0.45)) | cut(_open) | rot(0,${n(tilt)},0) | move(0,0,0.98) | mat("rockw", color="#fffdf8", roughness=0.22, clearcoat=0.9)
dot = box(0.34,0.03,0.07) | rot(0,${n(tilt)},0) | move(0.72,-0.02,1.02) | mat("dotr", color="#e5322d", emissive="#ff3b30", emission=${t < c[2] ? 2 : .3})
pivot = cyl(0.09,1.2,segs=48) | rot(90,0,0) | move(0,0.1,0.62) | mat("steel", roughness=0.2)
spring = tube([${[...Array(97)].map((_, i) => { const u = i / 96, a = u * 44; return `(${n(mix(0, -.12 * Math.sin(tilt * PI / 180) * 3, u) + .13 * Math.cos(a))},${n(.13 * Math.sin(a) + .02)},${n(mix(-.18, .42, u))})` }).join(',')}], 0.028, segs=10) | mat("chrome", roughness=0.1)
arm = join(box(1.75,0.62,0.07) | bevel(all,0.02,segs=3) | move(0.1,0.2,0), cyl(0.17,0.13,segs=64) | bevel(all,0.02,segs=3) | move(${X},0.05,-0.09)) | rot(0,${n(-g * 32)},0) | move(0,0,${n(cz + .15 + .02)}) | mat("copper", roughness=0.16, wear=0.1)
post = join(box(0.16,0.5,0.9) | bevel(all,0.02,segs=3) | move(-0.72,0.2,-0.82), box(0.5,0.5,0.1) | bevel(all,0.02,segs=3) | move(-0.72,0.2,-0.4)) | mat("brass", roughness=0.2, wear=0.2)
fixed = join(cyl(0.18,0.14,segs=64) | bevel(all,0.02,segs=3) | move(${X + .02},0.05,${n(cz - .07)}), box(0.6,0.5,0.08) | bevel(all,0.02,segs=3) | move(${X + .1},0.2,${n(cz - .18)}), box(0.12,0.5,0.8) | bevel(all,0.02,segs=3) | move(${X + .34},0.2,${n(cz - .55)})) | mat("copper2", color="#d98046", metallic=1, roughness=0.18)
wireA = tube([(-0.72,0.2,-1.2),(-0.75,0.25,-1.6),(-1.0,0.4,-2.1),(-1.1,0.5,-3.2)], 0.12, segs=24) | mat("wirer", color="#c81e24", roughness=0.35, clearcoat=0.5)
wireB = tube([(1.12,0.2,-1.2),(1.15,0.25,-1.6),(1.35,0.4,-2.1),(1.4,0.5,-3.2)], 0.12, segs=24) | mat("wireb", color="#1d1f27", roughness=0.35, clearcoat=0.5)
wallcut = box(9,0.5,9) | move(0,2.2,0) | mat("plaster", shader=noise, color="#31566a", color2="#264656", scale=3, roughness=0.9, bump=0.3)
`;
  if (on) { const z0 = cz + .0, z1 = cz + .03 + g * .44 + .05; for (let i = 0; i < 5; i++) { const q = f * 7 + i * 31, x0 = X + (r0(q) - .5) * .2, x1 = X + (r0(q + 3) - .5) * .2, p = []; for (let k = 0; k <= 6; k++) p.push([mix(x0, x1, k / 6) + (k % 6 ? (r0(q + k) - .5) * .13 : 0), -.13 + (r0(q + k + 9) - .5) * .05, mix(z0, z1, k / 6)]); s += `bolt${i} = tube([${p.map(P).join(',')}], ${i ? .008 : .015}, segs=8) | mat("bolt", color="#e8f8ff", emissive="#bfe6ff", emission=${i ? 60 : 110})\n` }
    for (let i = 0; i < 9; i++) { const a = r0(i * 3 + f) * PI, r = .1 + .35 * r0(i * 5 + f); s += `sp${i} = sphere(0.012) | move(${n(X + r * Math.cos(a) * 1.2)},-0.16,${n(z0 + .05 + r * (r0(i + f * 2) - .3))}) | mat("ember", color="#ffd9a0", emissive="#ffb04a", emission=45)\n` }
    s += `light("point", at=(${X},-0.35,${n(z0 + .06)}), power=${n(70 + 50 * r0(f))}, color="#9fd8ff", radius=0.05)\n` }
  return s + `light("area", at=(-2.6,-4.2,3.6), look=(0,0,0), size=1.8, power=330, color="#fff1de")
light("area", at=(3.4,-2.6,0.6), look=(0,0,0), size=(0.7,2.6), power=130, color="#bfe0ff")
light("area", at=(0.4,1.4,3.4), look=(0,0,0), size=1.2, power=120, color="#ffd7a0")
` + tail(size, spp, cam, tar, .035, L[5] * .97, -.1, .35, '#8fa6bd', .35) }
// ---------- the kitchen at night. Floor z=0, back wall y=1.6, camera in front (negative y)
export const SW = [-.62, 1.545, 1.42], CYL = [.44, .93, 0], WIN = [.35, 1.6, 1.95];
function kitchen(t, size, spp) { const act = t >= c[6], light = t < c[1] + .55 ? 1 : 0, open = act ? io(t, w(7, 0), w(7, 2)) : 0, turn = act ? io(t, w(6, 2), w(6, 4) + .1) : 0, out = t >= c[8];
  let L; if (t < INSIDE[0]) L = t < c[1] ? mv(lin(t, 0, c[1]), [SW[0] + .03, 1.5, 1.385, 20, 7, .80], [SW[0] + .02, 1.5, 1.395, 11, 4, .66]) : mv(io(t, c[1], INSIDE[0]), [SW[0] + .02, 1.5, 1.395, 11, 4, .66], [SW[0] + .028, 1.52, 1.42, 0, 0, .2]);
  else if (t < c[6]) L = mv(lin(t, c[5], c[6]), [.12, 1.1, .95, -6, 8, 4.0], [.14, 1.1, .9, -2, 7, 3.6]);
  else if (t < c[7]) L = mv(io(t, c[6], w(6, 3)), [.45, 1.0, .75, -12, 14, 2.4], [CYL[0], .93, .74, -20, 24, 1.05]);
  else L = mv(io(t, c[7], w(7, 3)), [.35, 1.4, 1.85, -12, 1, 2.5], [.26, 1.3, 1.45, -5, 4, 3.5]);
  const [cam, tar] = orb(L);
  const press = t < c[1] ? .5 + .5 * Math.sin(t * 2) * 0 : 1, rk = 7, glow = light ? 1 : 0, leaf = (sx, x0, a) => `box(0.50,0.03,0.98) | bevel(all,0.008,segs=2) | cut(box(0.40,0.2,0.88)) | move(${sx * .25},0,0) | rot(0,0,${n(a)}) | move(${n(x0)},${WIN[1] - .03},${WIN[2] - .0})`;
  const a = 82 * open;
  return `smooth(40)
floor = box(7,6,0.1) | move(0,-0.5,-0.05) | mat("floort", shader=checker, color="#d9d2c4", color2="#c7bdac", scale=2.4, roughness=0.18, clearcoat=0.6)
wallb = box(7,0.12,3.2) | cut(box(1.06,1,1.04) | move(${WIN[0]},0,${WIN[2] - 1.6})) | move(0,1.66,1.6) | mat("wallp", shader=noise, color="#e7c98f", color2="#dfbe80", scale=5, roughness=0.75, bump=0.12)
tiles = box(7,0.02,0.40) | move(0,1.594,1.06) | mat("tile", shader=checker, color="#f4efe4", color2="#cfe0dc", scale=9, roughness=0.12, clearcoat=0.9)
wallr = box(0.12,6,3.2) | move(1.75,-1.3,1.6) | mat("wallp2", color="#dcb878", roughness=0.8)
counter = box(3.6,0.62,0.05) | bevel(all,0.012,segs=3) | move(-0.1,1.28,0.84) | mat("marble", color="#ece7df", color2="#8c857c", scale=4, roughness=0.12, clearcoat=1)
cabl = box(1.5,0.56,0.8) | bevel(all,0.01,segs=2) | move(-0.95,1.31,0.41) | mat("cab", color="#2f6f73", roughness=0.4, clearcoat=0.3)
cabr = box(0.7,0.56,0.8) | bevel(all,0.01,segs=2) | move(1.32,1.31,0.41) | mat("cab", color="#2f6f73", roughness=0.4, clearcoat=0.3)
knobs = join([sphere(0.018) | move(-1.42+0.32*k,1.02,0.66) for k in range(4)]) | mat("brass", roughness=0.25)
stove = box(0.62,0.36,0.07) | bevel(all,0.014,segs=3) | move(0.02,1.24,0.91) | mat("steel", roughness=0.22)
rings = join([torus(0.075,0.012) | move(0.02+0.3*(k-0.5),1.25,0.955) for k in range(2)]) | mat("iron", color="#17181b", roughness=0.6)
pot = revolve([(0,0),(0.10,0),(0.115,0.02),(0.115,0.12),(0.122,0.123),(0.122,0.128),(0.108,0.128),(0.106,0.02),(0,0.015)], segs=96) | move(-0.13,1.25,0.965) | mat("potc", color="#c9743f", metallic=1, roughness=0.2)
cylbody = revolve([(0,0.03),(0.10,0.03),(0.145,0.07),(0.155,0.12),(0.155,0.42),(0.14,0.49),(0.09,0.54),(0.04,0.555),(0,0.555)], segs=128) | move(${CYL[0]},${CYL[1]},0) | mat("lpg", color="#d3202a", roughness=0.3, clearcoat=0.7)
cylfoot = cyl(0.12,0.05,z0=0,segs=96) | cut(cyl(0.108,0.2,segs=96)) | move(${CYL[0]},${CYL[1]},0) | mat("lpg", color="#d3202a", roughness=0.3, clearcoat=0.7)
cylband = cyl(0.1565,0.02,segs=128) | move(${CYL[0]},${CYL[1]},0.27) | mat("band", color="#f4efe6", roughness=0.4)
collar = cyl(0.095,0.13,z0=0,segs=96) | cut(cyl(0.087,0.5,segs=96)) | cut(box(0.11,0.5,0.06) | move(0,0,0.085)) | move(${CYL[0]},${CYL[1]},0.535) | mat("lpg", color="#d3202a", roughness=0.3, clearcoat=0.7)
valve = cyl(0.026,0.07,z0=0,segs=64) | move(${CYL[0]},${CYL[1]},0.55) | mat("brass", roughness=0.25)
regu = join(cyl(0.05,0.04,z0=0,segs=96) | bevel(all,0.01,segs=4), cyl(0.014,0.1,segs=32) | rot(0,90,0) | move(-0.07,0,0.02)) | move(${CYL[0]},${CYL[1]},0.618) | mat("regb", color="#3f78c9", roughness=0.35, clearcoat=0.6)
reguk = join(cyl(0.034,0.022,z0=0,segs=64) | bevel(top_rim,0.005,segs=3), box(0.085,0.018,0.018) | bevel(all,0.005,segs=3) | move(0,0,0.03)) | rot(0,0,${n(90 * turn)}) | move(${CYL[0]},${CYL[1]},0.658) | mat("regk", color="${turn > .9 ? '#23c16b' : '#1b1e26'}", roughness=0.35, clearcoat=0.6)
hose = tube([(${CYL[0] - .12},${CYL[1]},0.638),(${CYL[0] - .22},${CYL[1]},0.66),(${CYL[0] - .30},${CYL[1] + .02},0.76),(${CYL[0] - .32},${CYL[1] + .12},0.88),(${CYL[0] - .30},${CYL[1] + .25},0.91)], 0.012, segs=20) | mat("hose", color="#e8731f", roughness=0.45)
swp = box(0.235,0.02,0.125) | bevel(all,0.007,segs=4) | move(${SW[0]},${SW[1] + .035},${SW[2]}) | mat("platew", color="#fbf8f1", roughness=0.25, clearcoat=0.7)
swh = join([box(0.046,0.02,0.088) | move(${SW[0]}+0.056*(k-1.5),${SW[1] + .027},${SW[2]}) for k in range(4)]) | mat("gapd", color="#8e8a82", roughness=0.6)
rk = join([box(0.042,0.016,0.082) | bevel(all,0.004,segs=3) | rot(${rk},0,0) | move(${SW[0]}+0.056*(k-1.5),${SW[1] + .016},${SW[2]}) for k in range(4)]) | mat("rockw", color="#fffdf8", roughness=0.2, clearcoat=0.9)
rkd = join([box(0.012,0.003,0.005) | move(${SW[0]}+0.056*(k-1.5),${SW[1] + .004},${SW[2]}+0.03) for k in range(4)]) | mat("dotr", color="#e5322d", roughness=0.4)
${t < INSIDE[0] ? hand(t) : ''}shelf = box(1.1,0.24,0.035) | bevel(all,0.008,segs=3) | move(-0.95,1.47,1.86) | mat("walnut", roughness=0.4)
_jar = cyl(0.05,0.14,z0=0,segs=48) | bevel(top_rim,0.014,segs=4)
j1 = _jar | move(-1.3,1.47,1.878) | mat("spice1", color="#d98a1e", roughness=0.35, clearcoat=0.6)
j2 = _jar | move(-1.13,1.47,1.878) | mat("spice2", color="#a8281a", roughness=0.35, clearcoat=0.6)
j3 = _jar | move(-0.96,1.47,1.878) | mat("spice3", color="#5d7a2a", roughness=0.35, clearcoat=0.6)
j4 = _jar | move(-0.79,1.47,1.878) | mat("spice4", color="#e6c14a", roughness=0.35, clearcoat=0.6)
frame = box(1.14,0.14,1.12) | bevel(all,0.012,segs=2) | cut(box(1.0,1,0.98)) | move(${WIN[0]},1.6,${WIN[2]}) | mat("teak", color="#8a5a33", roughness=0.45)
leafl = ${leaf(1, WIN[0] - .5, -a)} | mat("teak", color="#8a5a33", roughness=0.45)
leafr = ${leaf(-1, WIN[0] + .5, a)} | mat("teak", color="#8a5a33", roughness=0.45)
night = box(6,0.05,4) | move(0,4.2,2) | mat("nightsky", color="#27406e", emissive="#27406e", emission=1.1)
moon = sphere(0.16) | move(0.62,4.0,2.62) | mat("moon", color="#fff6d8", emissive="#fff2c4", emission=6)
light("area", at=(-0.2,-0.4,2.9), look=(0,1.2,0.6), size=0.9, power=${n(light ? 62 : act ? 40 : 20)}, color="${light ? '#ffe2b4' : '#cfdcff'}")
light("area", at=(-1.9,-1.6,1.9), look=(0,1.2,0.8), size=(0.7,1.4), power=${n(light ? 24 : act ? 46 : 20)}, color="#a9c6ff")
light("area", at=(${WIN[0]},2.6,2.3), look=(${WIN[0]},0.4,0.4), size=(0.9,0.9), power=${n(14 + 30 * open)}, color="#9cc0ff")
light("area", at=(1.5,0.2,1.7), look=(0.5,1.1,0.4), size=0.5, power=14, color="#ffd2a0")
${t > BOOM && t < c[6] ? `light("point", at=(0.2,0.75,0.35), power=${n(150 * io(t, BOOM, BOOM + .12))}, color="#ff8a2a", radius=0.25)` : ''}
` + tail(size, spp, cam, tar, Math.min(.012, .004 * L[5]), L[5] * .99, 0, .3, '#5d7091', .28) }

// a mannequin hand (same white and blue as the dummies), one finger out. It stops just before the switch
function hand(t) { const k = io(t, -.5, w(0, 5)), q = t < w(0, 6) ? 0 : .5 * io(t, w(0, 6), w(0, 8)), sh = t > w(0, 6) ? .0015 * Math.sin(t * 60) * Math.exp(-(t - w(0, 6)) * 3) : 0, tip = [SW[0] + .030 + sh, SW[1] - mix(.13, .016, k) - q * .12, SW[2] + .012 - q * .03], D = (a, b, c) => [tip[0] + a, tip[1] + b, tip[2] + c], cap = (a, b, r1, r2) => `tube([${P(a)},${P(b)}],[${n(r1)},${n(r2)}],segs=32), sphere(${n(r1)},at=${P(a)},segs=32,rings=20), sphere(${n(r2)},at=${P(b)},segs=32,rings=20)`, W = [], J = [];
  const a0 = D(.002, -.008, -.002), a1 = D(.008, -.036, -.014), a2 = D(.016, -.062, -.034), kn = D(.026, -.088, -.064); W.push(cap(a0, a1, .0078, .0085), cap(a1, a2, .0086, .0092), cap(a2, kn, .0094, .0105)); J.push(`sphere(0.0099,at=${P(a1)},segs=32,rings=20)`, `sphere(0.0107,at=${P(a2)},segs=32,rings=20)`, `sphere(0.0122,at=${P(kn)},segs=32,rings=20)`);
  for (let i = 1; i < 4; i++) { const x = .019 * i, b = D(.026 + x, -.090 - .002 * i, -.068 - .006 * i), m = D(.022 + x, -.058, -.074 - .006 * i), e = D(.026 + x, -.070, -.098 - .005 * i); W.push(cap(b, m, .0105, .0095), cap(m, e, .0092, .0082)); J.push(`sphere(0.0118,at=${P(b)},segs=32,rings=20)`, `sphere(0.0104,at=${P(m)},segs=32,rings=20)`) }
  W.push(cap(D(.030, -.100, -.078), D(.052, -.150, -.155), .017, .020), cap(D(.056, -.100, -.084), D(.062, -.150, -.155), .018, .021), cap(D(.080, -.102, -.092), D(.074, -.150, -.155), .016, .019)); W.push(cap(D(.018, -.118, -.100), D(.006, -.088, -.100), .0105, .0092)); J.push(`sphere(0.024,at=${P(D(.066, -.168, -.185))},segs=40,rings=24)`); W.push(cap(D(.068, -.178, -.200), D(.110, -.300, -.420), .024, .034));
  return `handw = join([${W.join(',')}]) | mat("dummyw", color="#eef3fb", roughness=0.28, clearcoat=0.7)\nhandj = join([${J.join(',')}]) | mat("dummyj", color="#1559d6", roughness=0.3, clearcoat=0.8)\n` }
// ---------- outside, in front of the house: the phone call happens here
function outside(t, size, spp) { const e = t - c[8], pop = 1 - Math.exp(-e * 7) * Math.cos(e * 11), L = mv(lin(t, c[8], T), [0, 0, 1.05, -9, 3, 5.2], [0, 0, 1.05, 6, 4, 4.9]), [cam, tar] = orb(L), z = mix(.7, 1.22, pop), ring = e > .9 && e < 1.9 ? .8 * Math.sin(t * 70) : 0;
  return `smooth(40)
ground = box(14,14,0.1) | move(0,2,-0.05) | mat("grass", shader=noise, color="#2c4a2a", color2="#1f3a22", scale=22, roughness=0.95, bump=0.8)
path = box(1.3,7,0.04) | move(0,0.6,0.005) | mat("pathst", shader=checker, color="#a79a88", color2="#8f8373", scale=2.2, roughness=0.8)
house = box(5.4,0.3,3.1) | cut(box(1.0,1,2.15) | move(0,0,-0.48)) | cut(box(0.95,1,0.95) | move(-1.65,0,0.15)) | cut(box(0.95,1,0.95) | move(1.65,0,0.15)) | move(0,4.0,1.55) | mat("housew", shader=noise, color="#d9a66a", color2="#cf9a5d", scale=4, roughness=0.85, bump=0.15)
roof = box(6.0,1.0,0.14) | bevel(all,0.03,segs=2) | move(0,3.75,3.16) | mat("roofc", color="#8b3f2b", roughness=0.7)
dframe = box(1.14,0.2,2.22) | cut(box(1.0,1,2.15) | move(0,0,-0.03)) | move(0,3.84,1.10) | mat("teak", color="#6f4526", roughness=0.5)
door = box(0.96,0.05,2.1) | bevel(all,0.01,segs=2) | move(0.48,0,0) | rot(0,0,-105) | move(-0.49,3.8,1.06) | mat("doorp", color="#2f6f73", roughness=0.4, clearcoat=0.3)
wf = join([box(1.07,0.2,1.07) | cut(box(0.93,1,0.93)) | move(3.3*(k-0.5),3.84,1.70) for k in range(2)]) | mat("teak", color="#6f4526", roughness=0.5)
room = box(5.2,0.1,3) | move(0,5.4,1.5) | mat("roomw", color="#31486e", roughness=0.9)
sky = box(40,0.1,24) | move(0,16,6) | mat("nightsky", color="#14244a", emissive="#1b305f", emission=0.9)
moon = sphere(0.5) | move(3.0,15,8.6) | mat("moon", color="#fff6d8", emissive="#fff2c4", emission=5)
bush = join([sphere(0.34) | scale(1,0.8,0.8) | move(-1.25+2.5*(k%2)+0.34*(k//2)*(1 if k%2 else -1),3.35,0.22) for k in range(6)]) | mat("leafb", shader=noise, color="#2f5e2c", color2="#224a25", scale=30, roughness=0.9, bump=1.2)
phone = box(0.80,0.085,1.62) | bevel(all,0.04,segs=8) | rot(0,${n(ring)},0) | move(0,0,${n(z)}) | mat("phoneb", color="#15171d", roughness=0.18, clearcoat=1, metallic=0.4)
screen = box(0.735,0.004,1.545) | bevel(all,0.0015,segs=2) | rot(0,${n(ring)},0) | move(0,-0.0445,${n(z)}) | mat("screenb", color="#0d2a3f", emissive="#12405f", emission=0.55, roughness=0.08, clearcoat=1)
callb = cyl(0.115,0.012,segs=96) | rot(90,0,0) | rot(0,${n(ring)},0) | move(0,-0.05,${n(z - .50)}) | mat("callg", color="#1fbf5f", emissive="#1fd06a", emission=1.3, roughness=0.3)
light("area", at=(-2.4,-2.6,3.2), look=(0,0.4,1.2), size=1.4, power=150, color="#ffe3bd")
light("area", at=(2.6,-1.0,2.2), look=(0,0.4,1.2), size=(0.6,1.8), power=90, color="#9cc0ff")
light("area", at=(-3.6,0.5,4.8), look=(0,4,1.4), size=1.6, power=330, color="#a9c4ff")
light("area", at=(1.4,1.6,2.9), look=(0,0,1.3), size=0.9, power=80, color="#bcd2ff")
` + tail(size, spp, cam, tar, .03, L[5] * .97, 0, .25, '#5d7091', .3) }
