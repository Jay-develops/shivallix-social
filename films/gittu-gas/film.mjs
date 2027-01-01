// Gittu and the switch. One Bob scene per frame.
import fs from 'fs'; import { make, cl, lin, io, mix, PI, FOV, GX, GY, SX, SZ } from './anim.mjs'; import { room, gittu, switchu, n, P } from './set.mjs';
const A = make(JSON.parse(fs.readFileSync(new URL('./audio/cues.json', import.meta.url)))), { c, T } = A, r0 = i => { const q = Math.sin(i * 127.1) * 43758.5453; return q - Math.floor(q) };
export const FPS = 24, frames = Math.floor(T * FPS);
// every line of a character gets the same body movement at its end
const wrap = (txt, op) => txt.split('\n').map(l => /^\w+ = /.test(l) ? l + op : l).join('\n');
export function pipe(t, { size = [720, 1280], spp = 24 } = {}) { const s = A.shot(t), [cam, tar, d] = A.cam(t); if (s === 'H') return inside(t, size, spp, cam, tar, d);
  const G = A.g(t), S = A.sw(t), sx = 1 / Math.sqrt(G.sz), a = G.lean * PI / 180, hx = .11 * sx, hz = .618 * G.sz, h0 = [GX + G.dx + hx * Math.cos(a) + hz * Math.sin(a), GY, G.dz + hz * Math.cos(a) - hx * Math.sin(a)], fe = A.fire(t);
  const gop = ` | move(${n(-GX)},${n(-GY)},0) | scale(${n(sx)},${n(sx)},${n(G.sz)}) | rot(0,${n(G.lean)},${n(G.turn)}) | move(${n(GX + G.dx)},${n(GY)},${n(G.dz)})`, sop = ` | move(${n(S.fear * .0009 * Math.sin(t * 57))},0,${n(S.bob)})`;
  const sw = switchu({ look: S.look, lid: S.lid, tilt: S.tilt, smile: S.smile, press: S.press, open: S.open }).split('\n'), move = /^(srock|_?ew|_?ei|_?ep|_?eh|_?el|elash|smo|sto)/;
  return 'smooth(40)\n' + room({ h0, win: A.win(t), moon: 1 + 1.1 * A.win(t), fire: fe >= 0 ? 62 * (.8 + .2 * Math.sin(t * 31)) * Math.min(1, fe * 9) : 0, bulb: fe >= 0 ? .4 : 1 }) + wrap(gittu({ look: G.look, lid: G.lid, tilt: G.tilt, open: G.open, knob: G.knob, sweat: G.fear > 0, wob: G.fear > 0 ? 1 : 0, mouth: G.fear > 0 ? .020 : s === 'O' ? .016 : -.018 }), gop) + sw.map(l => move.test(l) ? l + sop : l).join('\n') + `camera(${P(cam)}, ${P(tar)}, fov=${FOV}, aperture=${n(Math.min(.012, .0052 * d))}, focus=${n(s === 'A' || s === 'I' || s === 'L' || s === 'P' ? d * .93 : d * .97)})
render(size=(${size}), spp=${spp}, ground=false, exposure=${fe >= 0 ? -.35 : 'BDFJN'.includes(s) ? -.08 : s === 'G2' ? -.08 : .22}, tonemap=aces, bloom=0.25, lens=0.3, bounces=6)\n` }
// ---------- inside the switch, cut open, dark like a little cave. 1 unit here = about 2 cm
function inside(t, size, spp, cam, tar, d) { const g = A.gap(t), on = A.spark(t), f = Math.floor(t * 24), tilt = mix(8, -8, cl(g / .24)), cz = -.34, X = .78, BAK = 'shader=noise, color="#4a3325", color2="#33221a", scale=5, roughness=0.55, clearcoat=0.25, dirt=0.5, rough_var=0.5';
  let s = `smooth(40)
_open = box(6,3,6) | move(0,-1.5,0)
shell = box(3.3,2.0,2.3) | bevel(all,0.12,segs=5) | cut(box(2.9,1.7,2.1) | move(0,0,0.12)) | cut(_open) | move(0,0,-0.35) | mat("bakel", ${BAK})
ribs = join([box(0.05,0.10,1.6) | bevel(all,0.012,segs=2) | move(-1.2+0.4*k,0.80,-0.35) for k in range(7)]) | mat("bakel", ${BAK})
plate = box(4.6,3.2,0.16) | bevel(all,0.05,segs=4) | cut(box(2.5,1.5,1)) | cut(_open) | move(0,0,0.86) | mat("platew", color="#efe5cf", roughness=0.35, clearcoat=0.5, dirt=0.35, rough_var=0.4)
rocker = join(box(2.3,1.3,0.34) | bevel(all,0.08,segs=5), box(0.3,0.5,0.75) | bevel(all,0.05,segs=3) | move(0,0,-0.45)) | cut(_open) | rot(0,${n(tilt)},0) | move(0,0,0.98) | mat("rockw", color="#f4ead4", roughness=0.3, clearcoat=0.7, dirt=0.3, rough_var=0.4)
pivot = cyl(0.09,1.2,segs=64) | rot(90,0,0) | move(0,0.1,0.62) | mat("steel", roughness=0.25, wear=0.5)
spring = join(tube([${[...Array(121)].map((_, i) => { const u = i / 120, a = u * 37.7; return `(${n(mix(0, -.825 * Math.sin(tilt * PI / 180), u) + .125 * Math.cos(a))},${n(.125 * Math.sin(a) + .13)},${n(mix(-.145, .175, u))})` }).join(',')}], 0.022, segs=12), cyl(0.155,0.03,segs=64) | move(${n(-.825 * Math.sin(tilt * PI / 180))},0.13,0.185)) | mat("steel", roughness=0.18, wear=0.4)
arm = join(box(1.75,0.62,0.07) | bevel(all,0.02,segs=3) | move(0.1,0.2,0), cyl(0.17,0.13,segs=90) | bevel(all,0.02,segs=4) | move(${X},0.05,-0.09)) | rot(0,${n(-g * 32)},0) | move(0,0,${n(cz + .17)}) | mat("brass", roughness=0.24, wear=0.7, dirt=0.35)
post = join(box(0.16,0.5,0.9) | bevel(all,0.02,segs=3) | move(-0.72,0.2,-0.82), box(0.5,0.5,0.1) | bevel(all,0.02,segs=3) | move(-0.72,0.2,-0.4)) | mat("brass", roughness=0.28, wear=0.6, dirt=0.4)
fixed = join(cyl(0.18,0.14,segs=90) | bevel(all,0.02,segs=4) | move(${X + .02},0.05,${n(cz - .07)}), box(0.6,0.5,0.08) | bevel(all,0.02,segs=3) | move(${X + .1},0.2,${n(cz - .18)}), box(0.12,0.5,0.8) | bevel(all,0.02,segs=3) | move(${X + .34},0.2,${n(cz - .55)})) | mat("copper", roughness=0.24, wear=0.7, dirt=0.35)
burn = cyl(0.135,0.006,segs=64) | move(${X + .02},0.03,${n(cz + .002)}) | mat("soot", shader=noise, color="#1a1512", color2="#4a3020", scale=30, roughness=0.9)
scr = join(cyl(0.10,0.06,segs=6) | rot(90,0,0) | move(-0.72,-0.06,-0.95), cyl(0.10,0.06,segs=6) | rot(90,0,0) | move(${X + .34},-0.06,-0.75)) | bevel(all,0.01,segs=2) | mat("steel", roughness=0.3, wear=0.6)
wireA = tube(spline([(-0.72,0.15,-1.2),(-0.75,0.15,-1.5),(-1.0,0.3,-2.1),(-1.1,0.4,-3.2)],8), 0.12, segs=32) | mat("wirer", color="#b3181d", roughness=0.4, clearcoat=0.4, dirt=0.3)
wireB = tube(spline([(1.12,0.15,-1.2),(1.15,0.15,-1.5),(1.35,0.3,-2.1),(1.4,0.4,-3.2)],8), 0.12, segs=32) | mat("wireb", color="#17181d", roughness=0.4, clearcoat=0.4, dirt=0.3)
wallcut = box(12,0.5,12) | move(0,2.2,0) | mat("plaster", shader=noise, color="#6b4426", color2="#4d2f1a", scale=2.2, roughness=0.95, bump=0.8)
dust = join([icosphere(0.006+0.006*rand(k),1) | move(-1.3+2.6*rand(k,1)+${n(.05)}*sin(${n(t)}*0.7+k),-0.5+1.1*rand(k,2),-1.1+1.8*rand(k,3)+${n(.04)}*sin(${n(t)}*0.5+2*k)) for k in range(70)]) | mat("dustm", color="#d8c3a0", roughness=1)
`;
  if (on) { const z0 = cz + .005, z1 = cz + .03 + g * .44 + .04; for (let i = 0; i < 6; i++) { const q = f * 7 + i * 31, x0 = X + (r0(q) - .5) * .22, x1 = X + (r0(q + 3) - .5) * .22, p = []; for (let k = 0; k <= 7; k++) p.push([mix(x0, x1, k / 7) + (k % 7 ? (r0(q + k) - .5) * .15 : 0), -.13 + (r0(q + k + 9) - .5) * .06, mix(z0, z1, k / 7)]); s += `bolt${i} = tube([${p.map(P).join(',')}], ${i ? .007 : .014}, segs=8) | mat("bolt", color="#e8f8ff", emissive="#a9d8ff", emission=${i ? 70 : 130})\n` }
    for (let i = 0; i < 16; i++) { const a = r0(i * 3 + f) * PI * 1.2 - .3, r = .1 + .6 * r0(i * 5 + f) ** 1.5; s += `sp${i} = sphere(${n(.006 + .008 * r0(i + f))},segs=12,rings=8) | move(${n(X + r * Math.cos(a) * 1.2)},${n(-.16 - .1 * r0(i + 2))},${n(z0 + .05 + r * .7 * (r0(i + f * 2) - .35))}) | mat("ember", color="#ffd9a0", emissive="#ff9a34", emission=60)\n` }
    s += `light("point", at=(${X},-0.34,${n(z0 + .06)}), power=${n(95 + 70 * r0(f))}, color="#8ecbff", radius=0.04)\n` }
  return s + `light("area", at=(-2.8,-4.0,3.4), look=(0,0,-0.1), size=1.1, power=330, color="#ffc98a")
light("area", at=(3.2,-2.2,-0.6), look=(0.4,0,-0.2), size=(0.4,2.0), power=120, color="#7fa8ff")
light("area", at=(0.3,0.62,0.55), look=(0.3,0.1,-0.5), size=0.5, power=42, color="#ffb870")
world(color="#2a2836", strength=0.45)
camera(${P(cam)}, ${P(tar)}, fov=${FOV}, aperture=${n(.0055 * d)}, focus=${n(d * .97)})
render(size=(${size}), spp=${spp}, ground=false, exposure=0.1, tonemap=aces, bloom=0.4, lens=0.3, bounces=6)\n` }
