// Curiosity Pop, gas lighter: one Bob scene per frame. t = film time. 1 unit of the plan = 0.1 m here.
import fs from 'fs'; const C = JSON.parse(fs.readFileSync(new URL('./audio/cues.json', import.meta.url))), c = C.cues.map(q => q.s), T = C.dur, w = (i, n) => C.cues[i].words[n].s, U = .1;
export const FPS = 24, frames = Math.floor(T * FPS);
const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lin = (t, a, b) => cl((t - a) / (b - a)), ss = x => x * x * (3 - 2 * x), io = (t, a, b) => ss(lin(t, a, b)), mix = (a, b, k) => a + (b - a) * k, r0 = i => { const q = Math.sin(i * 127.1) * 43758.5453; return q - Math.floor(q) }, mvv = (k, a, b) => a.map((v, i) => mix(v, b[i], k)), n = v => (+v).toFixed(5);
const press = (t, a, o, z = .45) => { const k = t < a ? 0 : t < o ? io(t, a, o) : 1 - io(t, o + .16, o + .16 + z), e = t - o, up = e < 0 ? 0 : e < .05 ? e / .05 : e < .16 ? 1 : 1 - io(t, o + .16, o + .16 + z); return { k, up, hit: e > .045 && e < .3, e: e - .045 } };
const HITS = [[-.5, -.05], [.55, .9], [1.3, 1.62], [2.35, 2.7], [3.1, 3.45]], tak = w(3, 1), ALL = [0, 2.3, 0, -16, 5, 30], MID = [0, -.9, 0, -14, 7, 13], CRY = [0, .95, 0, -16, 8, 7.4];
export function pose(t) { let P, L, m = 0, cp = 0, pulse = null; const I = i => [0, mix(8, 7.7, lin(i, 0, 1.7)), 0, -14, 6, mix(12.5, 11.4, lin(i, 0, 1.7))];
  if (t < c[1]) { let q = HITS[0]; for (const h of HITS) if (t >= h[0]) q = h; P = press(t, q[0], q[1], .3); L = mvv(io(t, 1.7, c[1]), I(t), ALL) }
  else if (t < c[2]) { P = press(t, 99, 99); L = mvv(io(t, c[1], c[2]), ALL, MID) }
  else if (t < c[3]) { const a = w(2, 0); P = { k: .55 * io(t, a, w(2, 7)) + .45 * io(t, w(2, 8), c[3]), up: 0, hit: false, e: -9 }; m = .012 * lin(t, a, c[3]) * Math.sin(t * 91); L = mvv(lin(t, c[2], c[3]), MID, [0, -.6, 0, 6, 6, 11]) }
  else if (t < c[4]) { P = press(t, -9, tak, 1.2); P.k = 1; if (t > tak) P.up = lin(t, tak, tak + .045); m = P.e > 0 ? .16 * Math.exp(-P.e * 9) * Math.sin(P.e * 70) : 0; L = mvv(io(t, tak + .4, c[4]), [0, -.4, 0, 6, 6, 10.4], [0, .5, 0, -8, 8, 9.2]) }
  else if (t < c[5]) { P = { k: 1, up: 1, hit: false, e: 9 }; L = mvv(io(t, c[4], w(4, 4)), [0, .5, 0, -8, 8, 9.2], CRY) }
  else if (t < c[6]) { const o = w(5, 1), o2 = w(5, 5); P = t < o2 - .32 ? press(t, -9, o, .2) : press(t, o2 - .32, o2, .3); if (t < o) P.k = 1; cp = P.e > 0 ? Math.exp(-P.e * 6) : 0; m = .03 * cp * Math.sin(t * 80); L = mvv(lin(t, c[5], c[6]), CRY, [0, 1.3, 0, 8, 8, 8.4]) }
  else if (t < c[7]) { const j = w(6, 6), z = w(6, 9); if (t < j) { P = { k: 1, up: 1, hit: false, e: 9 }; cp = 1; pulse = mix(1.7, 8.4, ss(lin(t, c[6], j))); L = mvv(io(t, c[6], j), [0, 1.3, 0, 8, 8, 8.4], [0, 8.5, 0, -6, 8, 7.4]) } else { P = { k: 1, up: 1, hit: t < j + .5 || (t > z - .1 && Math.floor(t * 30) % 12 < 10), e: 0 }; L = mvv(lin(t, j, c[7]), [0, 8.5, 0, -6, 8, 7.4], [0, 8.6, 0, 8, 6, 6.6]) } }
  else { const a = c[7]; let h = [a + .2, a + .7]; for (const z of [[a + .2, a + .7], [a + 1.4, a + 1.85], [T - .5, T - .05]]) if (t >= z[0]) h = z; P = press(t, h[0], h[1], .35); L = mvv(io(t, a, T), [0, 2.6, 0, -4, 5, 27], I(0)) }
  return { P, L, m, cp, pulse } }
const rv = p => '[' + p.map(([a, b]) => `(${n(a * U)},${n(b * U)})`).join(',') + ']', tubeP = [[.62, 2.2], [.62, 8.6], [.5, 8.9], [.4, 8.9], [.5, 8.5], [.5, 2.2]], bodyP = [[1.18, -3.6], [1.3, -3.2], [1.3, 1.6], [1.1, 2.3], [.63, 2.5], [.63, 2.2], [1.0, 1.9], [1.08, 1.5], [1.08, -3.6]];
const face = (p, s) => `extrude2d([${p.map(([a, b]) => `(${n(a * s * U)},${n(b * U)})`).join(',')}], 0.0006) | rot(90,0,0) | move(0,0.0002,0)`;
export function pipe(t, { size = [720, 1280], spp = 40 } = {}) { const { P, L, m, cp, pulse } = pose(t), by = mix(-3.5, -2.35, P.k), hy = mix(-1.75, -.62, P.up), f = Math.floor(t * 24), glowW = P.hit ? 1 : 0, cg = .12 + 3 * Math.max(cp, P.e > 0 && P.e < .5 ? Math.exp(-P.e * 8) : 0);
  const [tx, ty, tz, az, el, d] = L, A = az * Math.PI / 180, E = el * Math.PI / 180, cam = [tx + d * Math.sin(A) * Math.cos(E), ty + d * Math.sin(E), tz + d * Math.cos(A) * Math.cos(E)], B = ([X, Y, Z]) => `(${n(X * U)},${n(-Z * U)},${n(Y * U)})`, M = `move(${n(m * U)},0,${n(m * U)})`;
  const coil = [...Array(161)].map((_, i) => { const u = i / 160, a = u * 50.27; return `(${n(.74 * Math.cos(a) * U)},${n(.74 * Math.sin(a) * U)},${n(mix(by + .02, hy, u) * U)})` }).join(',');
  let s = `smooth(40)
_front = box(1,0.4,3) | move(0,-0.2,0)
tube_steel = revolve(${rv([...tubeP, tubeP[0]])}, segs=96) | cut(_front) | ${M} | mat("steel", roughness=0.16, wear=0.15)
body_red = revolve(${rv([...bodyP, bodyP[0]])}, segs=96) | cut(_front) | ${M} | mat("body", color="#c4141f", roughness=0.22, clearcoat=1)
tf1 = ${face(tubeP, 1)} | ${M} | mat("facea", color="#dfe5ec", roughness=0.35, metallic=0.6)
tf2 = ${face([...tubeP].reverse(), -1)} | ${M} | mat("facea", color="#dfe5ec", roughness=0.35, metallic=0.6)
bf1 = ${face(bodyP, 1)} | ${M} | mat("faceb", color="#ff6f73", roughness=0.5)
bf2 = ${face([...bodyP].reverse(), -1)} | ${M} | mat("faceb", color="#ff6f73", roughness=0.5)
button = cyl(${n(.98 * U)}, ${n(1.6 * U)}, segs=96) | bevel(bottom_rim, 0.012, segs=5) | move(0,0,${n((by - .8) * U)}) | ${M} | mat("btn", color="#20252e", roughness=0.35, clearcoat=0.6)
hammer = join(cyl(${n(.6 * U)}, ${n(.85 * U)}, segs=96) | bevel(all, 0.003, segs=3) | move(0,0,${n(.42 * U)}), cone(${n(.42 * U)}, ${n(.3 * U)}, ${n(.28 * U)}, segs=96) | move(0,0,${n(.985 * U)})) | move(0,0,${n(hy * U)}) | ${M} | mat("brass", roughness=0.18, wear=0.25)
spring = tube([${coil}], ${n(.075 * U)}, segs=14) | ${M} | mat("chrome", roughness=0.1)
cap1 = cyl(${n(.52 * U)}, ${n(.1 * U)}, segs=64) | bevel(all, 0.001, segs=2) | move(0,0,${n(.53 * U)}) | ${M} | mat("steel", roughness=0.2)
cap2 = cyl(${n(.5 * U)}, ${n(.12 * U)}, segs=64) | bevel(all, 0.001, segs=2) | move(0,0,${n(1.645 * U)}) | ${M} | mat("steel", roughness=0.2)
crystal = polygon(6, ${n(.46 * U)}, ${n(1.0 * U)}) | bevel(all, 0.002, segs=2) | move(0,0,${n(1.083 * U)}) | ${M} | mat("cry", color="#7fe4ff", roughness=0.06, clearcoat=1, subsurface=0.5, sss_radius=0.02, emissive="#2fc4ff", emission=${n(cg)})
wire = join(cyl(${n(.09 * U)}, ${n(6.6 * U)}, segs=32) | move(0,0,${n(5.01 * U)}), sphere(${n(.14 * U)}) | move(0,0,${n(8.36 * U)})) | ${M} | mat("copper", roughness=0.18${glowW ? ', emissive="#58ccff", emission=2.2' : ''})
`;
  if (pulse !== null) s += `pulse = sphere(0.021) | move(0,-0.006,${n(pulse * U)}) | mat("p", color="#dff6ff", emissive="#a8e8ff", emission=30)\nlight("point", at=(0,-0.09,${n(pulse * U)}), power=2.2, color="#7fd6ff", radius=0.02)\n`;
  if (P.hit) { for (let i = 0; i < 4; i++) { const q = f * 7 + i * 31, a = Math.PI + r0(q) * Math.PI, e = [.46 * Math.cos(a), -.46 * Math.sin(a), 8.72 + .12 * r0(q + 1)], p = [[0, 0, 8.44]]; for (let k = 1; k < 6; k++) p.push([e[0] * k / 6 + (r0(q + k) - .5) * .2, e[1] * k / 6 + (r0(q + k + 5) - .5) * .2, mix(8.44, e[2], k / 6) + (r0(q + k + 9) - .3) * .24]); p.push(e); s += `bolt${i} = tube([${p.map(v => `(${n((v[0] + m) * U)},${n(v[1] * U)},${n((v[2] + m) * U)})`).join(',')}], ${n((i ? .018 : .03) * U)}, segs=8) | mat("bolt", color="#e8f8ff", emissive="#bfeaff", emission=${i ? 60 : 110})\n` } s += `light("point", at=(0,-0.07,${n(8.95 * U)}), power=7, color="#8fdcff", radius=0.02)\n` }
  // the kitchen behind, out of focus
  s += `wall = box(9,0.1,5) | move(0,2.4,1.2) | mat("tile", shader=checker, color="#e9dcc3", color2="#dccbab", scale=5, roughness=0.18, clearcoat=0.8)
shelf = box(5,0.42,0.07) | bevel(all,0.01) | move(0,2.1,1.34) | mat("walnut", roughness=0.4)
counter = box(9,2.6,0.12) | move(0,1.5,-0.56) | mat("marble", color="#ece7df", color2="#8c857c", scale=2.2, roughness=0.12, clearcoat=1)
_jar = cyl(0.13,0.34,z0=0,segs=48) | bevel(top_rim,0.03,segs=4)
jar1 = _jar | move(-0.95,2.08,1.375) | mat("spice1", color="#d98a1e", roughness=0.35, clearcoat=0.6)
jar2 = _jar | move(-0.55,2.08,1.375) | mat("spice2", color="#a8281a", roughness=0.35, clearcoat=0.6)
jar3 = _jar | move(0.62,2.08,1.375) | mat("spice3", color="#5d7a2a", roughness=0.35, clearcoat=0.6)
jar4 = _jar | move(1.02,2.08,1.375) | mat("spice4", color="#e6c14a", roughness=0.35, clearcoat=0.6)
pot = revolve([(0,0),(0.40,0),(0.44,0.05),(0.44,0.46),(0.46,0.47),(0.46,0.49),(0.42,0.49),(0.41,0.06),(0,0.05)], segs=96) | move(0.95,1.75,-0.24) | mat("copper", roughness=0.22, wear=0.3)
stove = box(1.3,0.95,0.12) | bevel(all,0.02,segs=3) | move(0.95,1.75,-0.44) | mat("steel", roughness=0.25)
ring = torus(0.2,0.03) | move(0.95,1.75,-0.34) | mat("iron", color="#17181b", roughness=0.6)
flames = join([cone(0.018,0.002,0.085,segs=12) | move(0.95+0.235*cos(radians(k*20)),1.75+0.235*sin(radians(k*20)),${n(-.292 + .006 * Math.sin(t * 23))}) for k in range(18)]) | mat("fl", color="#3b7bff", emissive="#3f86ff", emission=26)
plant = join([tube([(0,0,0),(0.10*cos(radians(k*40)),0.10*sin(radians(k*40)),0.26),(0.34*cos(radians(k*40)),0.34*sin(radians(k*40)),0.34+0.04*(k%3))],[0.012,0.05,0.004],segs=10) | scale(1,1,1) for k in range(9)]) | move(-1.15,1.8,-0.18) | mat("leaf", color="#3f7d33", roughness=0.5)
planter = cone(0.17,0.22,0.32,segs=64) | move(-1.15,1.8,-0.34) | mat("terra", color="#b8623c", roughness=0.8)
light("area", at=(-1.5,-1.3,1.7), look=(0,0,0.35), size=1.0, power=62, color="#fff0dc")
light("area", at=(1.5,-0.5,0.9), look=(0,0,0.35), size=(0.4,1.4), power=20, color="#cfe2ff")
light("area", at=(0.5,1.2,2.1), look=(0,0,0.5), size=0.7, power=26, color="#ffd9a8")
light("area", at=(-1.2,1.0,2.3), look=(0,2.4,0.6), size=0.9, power=48, color="#ffdcae")
world(color="#b9c4d4", strength=0.35)
camera(${B(cam)}, ${B([tx, ty, tz])}, fov=30, aperture=${n(Math.min(.016, .0022 * d))}, focus=${n(d * U * .985)})
render(size=(${size}), spp=${spp}, ground=false, exposure=-0.15, tonemap=aces, bloom=0.3, bounces=6)
`; return s }
