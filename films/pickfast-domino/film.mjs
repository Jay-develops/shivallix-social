import fs from 'fs'; import { make, LANES, cl, mix } from './anim.mjs'; const u = p => new URL(p, import.meta.url), C = JSON.parse(fs.readFileSync(u('./audio/cues.json'))), A = make(C), b = fs.readFileSync(u('./data/motion.bin')), M = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), N = JSON.parse(fs.readFileSync(u('./data/names.json'))), n = v => (+v).toFixed(5);
export const FPS = 24, frames = Math.floor(A.T * FPS);
const at = (s, m) => { const f = Math.min(178.999, Math.max(0, s * 30)), i = Math.floor(f), k = f - i, a = (i * N.length + m) * 7, e = a + N.length * 7, p = [0, 1, 2].map(q => mix(M[a + q], M[e + q], k)); let r = [3, 4, 5, 6].map(q => M[a + q]), z = [3, 4, 5, 6].map(q => M[e + q]); if (r.reduce((s, x, q) => s + x * z[q], 0) < 0) z = z.map(x => -x); r = r.map((x, q) => mix(x, z[q], k)); const L = Math.hypot(...r); return [p, r.map(x => x / L)] };
const eul = ([X, Y, Z, W]) => { const [x, y, z] = [X, -Z, Y], d = 180 / Math.PI; return [Math.atan2(2 * (y * z + W * x), 1 - 2 * (x * x + y * y)) * d, Math.asin(cl(-2 * (x * z - W * y), -1, 1)) * d, Math.atan2(2 * (x * y + W * z), 1 - 2 * (y * y + z * z)) * d] };
export function pipe(t, { size = [720, 1280], spp = 32 } = {}) { const s = A.sim(t), v = A.cam(t), d = Math.hypot(v[0] - v[3], v[1] - v[4], v[2] - v[5]); let o = 'smooth(35)\n_d = box(0.12,0.036,0.24,z0=0) | bevel(all,0.006,segs=4)\n';
  const put = (g, m) => { const [p, q] = at(s, m), r = eul(q); return `${g} | rot(${r.map(n).join(',')}) | move(${n(p[0])},${n(-p[2])},${n(p[1])})` };
  for (const [k, col, x] of LANES) { const ids = N.map((q, i) => [q, i]).filter(q => q[0].startsWith(k + '_')); o += `dom_${k} = join([${ids.map(q => put('_d', q[1])).join(',\n')}]) | mat("piece${k}", color="${col}", roughness=0.18, clearcoat=0.8)\nlane_${k} = box(0.3,4.62,0.012,z0=-0.012) | bevel(vertical,0.03,segs=5) | move(${x},2.1,0) | mat("lane${k}", color="${col}", roughness=0.55, color2="${col}")\n` }
  o += `balls = join([${N.map((q, i) => [q, i]).filter(q => /^ball/.test(q[0])).map(q => put('sphere(0.045,segs=48,rings=32)', q[1])).join(',')}]) | mat("chrome", roughness=0.05)\n`;
  o += `fin1 = join([box(0.1,0.1,0.006,z0=-0.002) | move(-0.75+0.1*i,4.42+0.1*j,0) for i in range(16) for j in range(2) if (i+j)%2==0]) | mat("finw", color="#ffffff", roughness=0.4)\nfin2 = join([box(0.1,0.1,0.006,z0=-0.002) | move(-0.75+0.1*i,4.42+0.1*j,0) for i in range(16) for j in range(2) if (i+j)%2==1]) | mat("finb", color="#15171c", roughness=0.4)
table = box(2.3,5.6,0.12,z0=-0.132) | bevel(all,0.03,segs=5) | move(0,2.1,0) | mat("walnut", roughness=0.3, clearcoat=0.5)
floor = box(40,40,0.1,z0=-1.2) | mat("floor", color="#e8d9c4", roughness=0.7)
back = box(40,0.2,16,z0=-1.2) | move(0,13,0) | mat("back", color="#f2c9a0", roughness=0.9)
back2 = box(40,0.2,16,z0=-1.2) | move(0,-11,0) | mat("back", color="#f2c9a0", roughness=0.9)
light("area", at=(-3.2,0.5,4.6), look=(0,2.2,0), size=1.8, power=560, color="#fff1dd")
light("area", at=(3.6,3.6,3.4), look=(0,2.2,0), size=2.0, power=260, color="#ffe3c4")
light("area", at=(0.5,-3.8,4.2), look=(0,1.8,0), size=2.0, power=170, color="#dbe8ff")
world(color="#e6d6c6", strength=0.55)
camera((${n(v[0])},${n(v[1])},${n(v[2])}),(${n(v[3])},${n(v[4])},${n(v[5])}),fov=${n(v[6])},aperture=0.008,focus=${n(d)})
render(size=(${size}), spp=${spp}, ground=false, tonemap=aces, exposure=-0.1, bloom=0.1, bounces=5)\n`; return o }
