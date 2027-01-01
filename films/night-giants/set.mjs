// The night the giants died: characters and places. She is about 1 unit high, faces look along -y, ground z=0
import { fileURLToPath } from 'url'; const pic = f => fileURLToPath(new URL('./data/' + f, import.meta.url)).replace(/\\/g, '/');
const WOOD = (f, tint, em) => `woods = plane(47,47,t=0) | rot(90,0,0) | move(0,40,9.4) | mat("woods", texture="${pic(f)}", color="#000000", roughness=1, emissive="${tint}", emission=${n(em)})\n`;
export const n = v => (+v).toFixed(4), P = v => `(${v.map(n).join(',')})`, r = i => { const q = Math.sin(i * 127.1 + 3.3) * 43758.5453; return q - Math.floor(q) }, mix = (a, b, k) => a + (b - a) * k, PI = Math.PI;
const ins = (s, op) => s.split('\n').map(l => /^_?\w+ = /.test(l) && !/^(prig|pp) = /.test(l) ? l.replace(/ \| mat\((?!.* \| mat\()/, op + ' | mat(') : l).join('\n');
function eye(id, c, R, look, lid, tilt, lidMat, op = '', o = {}) { const { pup = .895, iris = '#2a160c', white = '#f8f1e4' } = o, [x, y, z] = c, lx = look[0] * .34, lz = look[1] * .34, k = Math.sqrt(1 - lx * lx - lz * lz), at = q => `${n(x + lx * R * q)},${n(y - k * R * q)},${n(z + lz * R * q)}`; return `ew${id} = sphere(${n(R)},segs=80,rings=54) | move(${n(x)},${n(y)},${n(z)})${op} | mat("eyew", color="${white}", roughness=0.08, clearcoat=1)
ep${id} = sphere(${n(R * pup)},segs=72,rings=48) | move(${at(1.06 - pup)})${op} | mat("pup${iris.slice(1)}", color="${iris}", roughness=0.05, clearcoat=1)
${o.pupil ? `eq${id} = sphere(${n(R * o.pupil)},segs=56,rings=36) | move(${at(1.10 - o.pupil)})${op} | mat("pupb", color="#0c0705", roughness=0.05, clearcoat=1)\n` : ''}${lid > .6 ? '_' : ''}eh${id} = join(sphere(${n(R * .17)},segs=32,rings=20) | move(${n(x + lx * R - R * .24)},${n(y - k * R * .98)},${n(z + lz * R + R * .28)}), sphere(${n(R * .08)},segs=24,rings=16) | move(${n(x + lx * R + R * .22)},${n(y - k * R * 1.01)},${n(z + lz * R - R * .20)}))${op} | mat("gl", color="#ffffff", emissive="#ffffff", emission=${n(o.glint ?? 2)})
el${id} = sphere(${n(R * 1.15)},segs=80,rings=54) | cut(sphere(${n(R * 1.09)},segs=80,rings=54)) | cut(box(${n(R * 4)},${n(R * 4)},${n(R * 2)}) | move(0,0,${n(-R)})) | rot(${n(-64 + 112 * lid)},0,0) | rot(0,${n(tilt)},0) | move(${n(x)},${n(y)},${n(z)})${op} | ${lidMat}\n` }
// the tiny mother. id lets her pups use the same body, smaller
export function tiny(o = {}) { const { id = 'p', at = [0, 0, 0], k = 1, turn = 0, sq = 1, lean = [0, 0, 0], head = [0, 0, 0], hl = [.17, -.42, .56], hr = [-.17, -.42, .56], tail = 0, ear = 0, look = [0, 0], lid = .10, tilt = 4, seed = 1, fur = 1, glint = 2, cold = 0 } = o, hb = ` | bind(pp${id},"head")`, op = ` | scale(${n(k / Math.sqrt(sq))},${n(k / Math.sqrt(sq))},${n(k * sq)}) | rot(0,0,${n(turn)}) | move(${at.map(n).join(',')})`, LID = 'mat("plid", color="#8a5230", roughness=0.7)';
  let s = `prig${id} = skeleton([("hips",(0,0,0.20),(0,0,0.42),0),("chest",0,(0,-0.02,0.66),"hips"),("head",0,(0,-0.04,1.12),"chest"),("arm_l",(0.19,-0.10,0.60),(0.25,-0.26,0.48),"chest"),("fore_l",0,(0.22,-0.40,0.42),"arm_l"),("hand_l",0,(0.21,-0.46,0.41),"fore_l"),("tail1",(0,0.26,0.16),(0.02,0.60,0.10),"hips"),("tail2",0,(0.05,0.95,0.16),"tail1"),("tail3",0,(0.10,1.25,0.34),"tail2")])
pp${id} = pose(prig${id}, hips=(${lean.map(n).join(',')}), head=(${head.map(n).join(',')}), tail1=(0,0,${n(tail)}), tail2=(0,0,${n(tail * 1.2)}), tail3=(0,0,${n(tail * 1.3)}))
pp${id} = reach(pp${id},"hand_l",${P(hl)},bend=(1,0.2,-0.6))
pp${id} = reach(pp${id},"hand_r",${P(hr)},bend=(-1,0.2,-0.6))
_bb${id} = sphere(0.33,segs=56,rings=40) | scale(1,0.95,1.12) | move(0,0.02,0.38)
_hh${id} = sphere(0.285,segs=56,rings=40) | scale(1.08,1,0.96) | move(0,-0.05,0.88)
_sn${id} = cone(0.20,0.075,0.34,segs=40) | rot(90,0,0) | move(0,-0.36,0.81)
_ft${id} = join([sphere(0.115,segs=32,rings=22) | scale(0.95,1.75,0.55) | move(q*0.19,-0.20,0.06) for q in (-1,1)] + [sphere(0.19,segs=32,rings=22) | scale(0.8,1.05,1.05) | move(q*0.20,-0.02,0.20) for q in (-1,1)])
_ar${id} = join([tube([(q*0.17,-0.06,0.60),(q*0.25,-0.26,0.48),(q*0.22,-0.40,0.42)],[0.075,0.055,0.050],segs=20) for q in (-1,1)])
_er${id} = join([sphere(0.155,segs=36,rings=26) | scale(1,0.34,1.05) | rot(0,q*18,0) | move(q*0.235,0.02,1.13) for q in (-1,1)])
body${id} = _bb${id} | smooth_add(_hh${id},0.12,voxel_size=0.016) | smooth_add(_sn${id},0.07,voxel_size=0.016) | smooth_add(_ft${id},0.05,voxel_size=0.016) | smooth_add(_ar${id},0.04,voxel_size=0.016) | smooth_add(_er${id},0.03,voxel_size=0.016) | bind(pp${id}) | smooth(60)${op} | mat("pfur", color="#8a5230", roughness=0.9, sheen=0.5)${fur ? ` | fur(length=${n(.078 * k)}, density=1, thick=${n(.0021 * k)}, lift=0.45, clump=0.45, curl=0.06, jitter=0.4, lie=(0,0.45,-1), color="${cold ? '#6e4a35' : '#8c4f28'}", tip="${cold ? '#b39a86' : '#e6b27c'}")` : ''}
tail${id} = tube([(0,0.24,0.16),(0.02,0.60,0.10),(0.05,0.95,0.16),(0.10,1.25,0.34)],[0.055,0.042,0.030,0.012],segs=20) | bind(pp${id})${op} | mat("ptail", color="#c98d78", roughness=0.6, subsurface=0.4, sss_radius=0.03)
earin${id} = join([sphere(0.105,segs=32,rings=22) | scale(1,0.22,1.05) | rot(0,q*18,0) | move(q*0.235,-0.040,1.135) for q in (-1,1)])${hb}${op} | mat("pear", color="#e0a08c", roughness=0.7, subsurface=0.5, sss_radius=0.03)
paws${id} = join(sphere(0.052,segs=28,rings=20) | move(0.215,-0.43,0.415) | bind(pp${id},"hand_l"), sphere(0.052,segs=28,rings=20) | move(-0.215,-0.43,0.415) | bind(pp${id},"hand_r"))${op} | mat("ppaw", color="#dc9c86", roughness=0.6, subsurface=0.4, sss_radius=0.03)
nose${id} = sphere(0.052,segs=36,rings=24) | scale(1.2,0.9,0.9) | move(0,-0.535,0.835)${hb}${op} | mat("pnose", color="#3a1a14", roughness=0.2, clearcoat=1)
whis${id} = join([tube([(q*0.06,-0.47,0.79+0.02*j),(q*0.24,-0.50,0.79+0.045*j),(q*0.40,-0.44,0.77+0.075*j)],[0.0035,0.0028,0.001],segs=6) for q in (-1,1) for j in (-1,0,1)])${hb}${op} | mat("whisk", color="#f3e6d2", roughness=0.5)
mouth${id} = tube([(-0.055,-0.485,0.755),(0,-0.515,0.738),(0.055,-0.485,0.755)],[0.003,0.007,0.003],segs=10)${hb}${op} | mat("pnose", color="#3a1a14", roughness=0.3)
`; const ey = eye('a' + id, [-.155, -.245, .945], .105, look, lid, -tilt, LID, hb, { glint }) + eye('b' + id, [.155, -.245, .945], .105, look, lid, tilt, LID, hb, { glint });
  s += ins(ey, op).replace(/\n$/, '') + '\n'; const sx = (hl[0] + hr[0]) / 2, sy = (hl[1] + hr[1]) / 2 - .05, sc = Math.cos(turn * PI / 180), ss = Math.sin(turn * PI / 180); if (seed) s += seedAt([at[0] + (sx * sc - sy * ss) * k, at[1] + (sx * ss + sy * sc) * k, at[2] + ((hl[2] + hr[2]) / 2 + .02) * k * sq], k, turn, 'seed' + id); return s }
export const seedAt = (p, k = 1, turn = 0, id = 'seed') => `${id} = sphere(0.095,segs=48,rings=32) | scale(0.85,0.85,1.25) | rot(12,0,${n(turn)}) | scale(${n(k)}) | move(${p.map(n).join(',')}) | mat("seedm", shader=noise, color="#c8742a", color2="#7f3f14", scale=14, roughness=0.3, clearcoat=0.7)\n`;
// the giant. head: base of the skull, yaw and pitch in degrees, jaw 0..1, k size
const HIDE = (c = 0) => `mat("hide", shader=voronoi, color="${c ? '#59604f' : '#87894a'}", color2="${c ? '#2e332c' : '#3f4a22'}", scale=5.5, roughness=0.58, clearcoat=0.10, bump=1.1, rough_var=0.5, dirt=0.5)`;
export function rexHead(o = {}) { const { at = [0, 4, 6], yaw = 0, pitch = 0, roll = 0, jaw = 0, k = 2.3, look = [0, -.4], lid = .22, tilt = -8, cold = 0, glint = 2 } = o, M = HIDE(cold), op = ` | scale(${n(k)}) | rot(${n(-pitch)},${n(roll)},${n(yaw)}) | move(${at.map(n).join(',')})`, ja = 26 * jaw;
  let s = `_cr = sphere(1,segs=72,rings=50) | scale(0.92,1.05,0.88) | move(0,0,0.52)
_sn = sphere(1,segs=72,rings=50) | scale(0.66,1.32,0.50) | move(0,-1.38,0.40)
_br = join([sphere(0.30,segs=40,rings=28) | scale(1.05,1.25,0.55) | rot(0,q*-16,0) | move(q*0.52,-0.72,1.20) for q in (-1,1)])
_no = join([sphere(0.17,segs=32,rings=22) | move(q*0.27,-2.42,0.68) for q in (-1,1)])
_ho = join([sphere(0.05,segs=24,rings=16) | scale(1,1.4,0.8) | move(q*0.30,-2.56,0.70) for q in (-1,1)])
rhead = _cr | smooth_add(_sn,0.35,voxel_size=0.05) | smooth_add(_br,0.14,voxel_size=0.05) | smooth_add(_no,0.12,voxel_size=0.05) | cut(_ho) | smooth(60) | ${M}
_jw = sphere(1,segs=64,rings=44) | scale(0.60,1.38,0.27) | move(0,-1.22,-0.20)
_jb = sphere(0.5,segs=48,rings=32) | scale(1.15,0.9,0.75) | move(0,-0.05,-0.05)
rjaw = _jw | smooth_add(_jb,0.25,voxel_size=0.05) | smooth(60) | rot(${n(ja)},0,0) | ${M}
rgum = sphere(1,segs=56,rings=36) | scale(0.50,1.22,0.16) | move(0,-1.22,0.02) | rot(${n(ja)},0,0) | mat("gum", color="#8c3a36", roughness=0.35, clearcoat=0.5)
rpal = sphere(1,segs=56,rings=36) | scale(0.40,1.00,0.09) | move(0,-1.22,-0.06) | mat("gum", color="#8c3a36", roughness=0.35, clearcoat=0.5)
rtee = join([cone(0.052,0.008,0.20,segs=16) | rot(180,0,0) | move(q*(0.50-0.030*i*i*0.55),-1.05-0.27*i,-0.02) for q in (-1,1) for i in range(6)]) | mat("tooth", color="#f4e8cc", roughness=0.25, clearcoat=0.6)
rtel = join([cone(0.045,0.008,0.17,segs=16) | move(q*(0.44-0.028*i*i*0.5),-1.10-0.26*i,0.05) for q in (-1,1) for i in range(5)]) | rot(${n(ja)},0,0) | mat("tooth", color="#f4e8cc", roughness=0.25, clearcoat=0.6)
` + eye('r', [-.50, -.86, .98], .285, look, lid, -tilt, M, '', { pup: .84, iris: '#d9962a', pupil: .62, glint }) + eye('s', [.50, -.86, .98], .285, look, lid, tilt, M, '', { pup: .84, iris: '#d9962a', pupil: .62, glint });
  return ins(s.replace(/rgum = /, 'rgum = '), op) }
export function rexBody(o = {}) { const { at = [0, 9, 0], k = 1, cold = 0, head = [0, 4, 6], lie = 0 } = o, M = HIDE(cold), x = at[0], y = at[1], hz = lie ? 2.2 : 8.2; return `_rb = sphere(1,segs=64,rings=44) | scale(3.0,4.6,2.9) | move(${n(x)},${n(y)},${n(hz)})
_rn = tube(spline([${P([x, y - 2.6, hz + 1.0])},${P([mix(x, head[0], .5), mix(y - 2.6, head[1], .55), mix(hz + 2.2, head[2], .5) + (lie ? 0 : .9)])},${P([head[0], head[1] + .3, head[2] + .9])}],8),[2.3,2.2,2.1,2.0,1.95,1.9,1.85,1.8,1.8,1.8,1.8,1.8,1.8,1.8,1.8,1.8,1.8],segs=40)
${lie ? `_rl = join([sphere(1,segs=40,rings=28) | scale(1.5,2.4,1.5) | move(${n(x)}+q*2.7,${n(y)}+0.6,1.4) for q in (-1,1)])` : `_rl = join([sphere(1,segs=48,rings=32) | scale(1.45,2.0,2.5) | move(${n(x)}+q*2.1,${n(y)}+0.3,6.2) for q in (-1,1)] + [tube([(${n(x)}+q*2.2,${n(y)},5.0),(${n(x)}+q*2.25,${n(y)}+0.9,2.6),(${n(x)}+q*2.25,${n(y)}-0.1,0.7)],[1.25,0.85,0.75],segs=32) for q in (-1,1)])`}
_rt = tube(spline([${P([x, y + 3, hz + .2])},${P([x + .8, y + 7.5, hz - (lie ? 1.0 : .4)])},${P([x + 2.6, y + 12, hz - (lie ? 1.6 : -.3)])}],8),0.9,segs=32)
rbody = _rb | smooth_add(_rn,1.0,voxel_size=0.16) | smooth_add(_rl,0.8,voxel_size=0.16) | smooth_add(_rt,1.2,voxel_size=0.16) | smooth(60) | ${M}\n${lie ? '' : foot([x - 2.25, y - .7, 0], cold, 'f1') + foot([x + 2.25, y - .7, 0], cold, 'f2')}` }
export const foot = (p, cold = 0, id = 'f0', k = 1) => `_t${id} = join([tube(spline([(0,0.3,0.75),(q*0.55,-0.7,0.50),(q*0.85,-1.75,0.30)],6),0.42,segs=32) for q in (-1,0,1)])
_a${id} = tube([(0,0.2,0.6),(0,0.7,2.2),(0,0.2,4.2)],[0.85,0.72,0.95],segs=40)
foot${id} = _a${id} | smooth_add(_t${id},0.35,voxel_size=0.07) | smooth(60) | scale(${n(k)}) | move(${p.map(n).join(',')}) | ${HIDE(cold)}
claw${id} = join([cone(0.20,0.02,0.62,segs=28) | rot(104,0,0) | move(q*0.90,-2.20,0.24) for q in (-1,0,1)]) | scale(${n(k)}) | move(${p.map(n).join(',')}) | mat("claw", color="#2e2721", roughness=0.35, clearcoat=0.5)\n`;
// ---------- places
export function forest(o = {}) { const { fire = 0, sun2 = 0 } = o; return `ground = terrain(40,40,0.5,res=180,seed=4,octaves=5,scale=6,flat=(0,0,4.5)) | move(0,6,-0.03) | mat("soil", shader=noise, color="#6b4a2a", color2="#43301c", scale=1.4, roughness=1, bump=0.6)
moss = box(13,8,0.05) | move(0,0.4,-0.02) | mat("mossm", color="#5d6e26", roughness=1) | fur(length=0.11, density=0.55, thick=0.011, lift=0.75, clump=0.3, curl=0.2, jitter=0.7, color="#55691f", tip="#a9b04a")
log = cyl(0.46,4.6,segs=60) | rot(0,90,18) | move(-2.5,2.2,0.38) | mat("bark", shader=noise, color="#6e4a2c", color2="#3c2716", scale=5, roughness=0.95, bump=1.2)
shro = join([cyl(0.045,0.26,z0=0,segs=28) | move(x,y,0) for (x,y) in ((1.55,-0.35),(1.80,-0.12),(-1.60,0.25))]) | mat("stem", color="#efe2c8", roughness=0.7, subsurface=0.4, sss_radius=0.05)
shrc = join([sphere(0.17,segs=40,rings=28) | scale(1,1,0.62) | move(x,y,0.27) for (x,y) in ((1.55,-0.35),(1.80,-0.12),(-1.60,0.25))]) | mat("cap", color="#c8502a", roughness=0.35, clearcoat=0.5, subsurface=0.3, sss_radius=0.05)
fsoil = join([sphere(0.22,segs=24,rings=16) | scale(1,1,0.4) | move(x,y,0.02) for (x,y) in ((-2.7,-0.2),(2.75,0.9),(-3.2,3.2),(3.3,3.6),(1.0,4.2))]) | mat("soil2", color="#3d2b1a", roughness=1) | leaves("fern", size=1.9, count=34, faces="top", droop=0.75, hue=0.4, color="#5f7d2a")
${WOOD('forest.jpg', fire ? '#ff8038' : '#ffe6bd', 1.0 + .9 * fire + 1.2 * sun2)}ta = tree("maple", 11, 3, leaves=2600, color="#a8862c", hue=0.6) | move(-7.2,15,-0.3)
tb = tree("oak", 12, 11, leaves=2600, color="#6f8a2e", hue=0.6) | move(7.8,17,-0.3)
sky = box(110,0.5,60) | move(0,50,14) | mat("skyw", shader=gradient, color="${fire ? '#ff9a3c' : '#ffdf9e'}", color2="${fire ? '#ff5a1e' : '#ffb765'}", emissive="${fire ? '#ff7a26' : '#ffca80'}", emission=${n(1.0 + 1.2 * fire + 1.5 * sun2)})
motes = join([icosphere(0.004+0.006*rand(k,3),1) | move(-3+6*rand(k,8),-1.6+4*rand(k,9),0.2+4*rand(k,11)) for k in range(80)]) | mat("motes", color="#ffe9b8", emissive="#ffd98a", emission=${n(3 + 12 * fire)})
light("sun", dir=(0.50,-0.76,-0.34), power=${n(7.5 + 6 * sun2 + 3 * fire)}, color="${fire ? '#ff8a3a' : '#ffbf76'}")
light("area", at=(-4.4,-5.2,4.6), look=(0,0,1), size=3.6, power=${n(420 * (1 - .4 * fire))}, color="${fire ? '#ffb080' : '#ffe0bc'}")
light("area", at=(5.0,-2.5,3.0), look=(0,0,1), size=(2,3), power=120, color="#bcd4ff")
light("area", at=(0,3.2,5.5), look=(0,0,1), size=(4,1), power=${n(260 + 300 * fire)}, color="#ffb45e")
world(top="${fire ? '#7a3a28' : '#a9c0dc'}", horizon="${fire ? '#ff8a42' : '#ffd29a'}", bottom="#7a5a3a", strength=0.36)\n` }
export function ashes(o = {}) { const { dawn = 0 } = o; return `ground = terrain(40,40,0.6,res=180,seed=4,octaves=5,scale=5,flat=(0,0,4.5)) | move(0,6,-0.03) | mat("ash", shader=noise, color="${dawn ? '#8b8078' : '#6d6c70'}", color2="${dawn ? '#5f554e' : '#48484d'}", scale=1.6, roughness=1, bump=0.9)
dead = join([${[[-3.4,4.5,6.5],[3.6,5.2,7.5],[-6.5,9,9],[6.8,10,9.5],[1.8,12,8],[-2.2,14,9],[10,15,11],[-11,15,11]].map(([x, y, h], i) => `tube(spline([${P([x, y, -.2])},${P([x + .5 * r(i + 1) - .25, y, h * .5])},${P([x + 1.6 * r(i + 20) - .8, y + .5, h])}],6),[0.34,0.32,0.30,0.27,0.24,0.20,0.16,0.13,0.10,0.07,0.05,0.04,0.03],segs=20), tube([${P([x, y, h * .55])},${P([x + (i % 2 ? 1 : -1) * 1.1, y + .2, h * .78])}],[0.13,0.03],segs=14)`).join(',')}]) | mat("char", shader=noise, color="#2b2725", color2="#151312", scale=4, roughness=0.95, bump=1)
log = cyl(0.46,4.6,segs=60) | rot(0,90,18) | move(-2.5,2.2,0.36) | mat("char", shader=noise, color="#2b2725", color2="#151312", scale=4, roughness=0.95, bump=1)
sky = box(110,0.5,60) | move(0,50,14) | mat("skyd", shader=gradient, color="${dawn ? '#f0c79a' : '#5a5d68'}", color2="${dawn ? '#c9a08c' : '#33353f'}", emissive="${dawn ? '#f2bd86' : '#454955'}", emission=${n(mix(.85, 1.0, dawn))})
flakes = join([icosphere(0.012+0.018*rand(k,3),1) | move(-4+8*rand(k,8),-2.5+8*rand(k,9),(6*rand(k,11)-${n(o.t || 0)}*(0.25+0.2*rand(k,4)))%6) for k in range(${dawn ? 50 : 170})]) | mat("flake", color="${dawn ? '#ffe2b8' : '#a9a9ae'}", roughness=1${dawn ? ', emissive="#ffcf90", emission=1.5' : ''})
${dawn ? [[45, 0.2, '#e3a878', .80, 0], [38, -2.6, '#b97c58', .60, 4]].map(([y, z, c, e, x], i) => `line${i} = plane(36,25,t=0) | rot(90,0,0) | move(${x},${y},${z}) | mat("line${i}", texture="${pic('line.png')}", color="#000000", roughness=1, emissive="${c}", emission=${e})`).join('\n') + '\n' : WOOD('dead.jpg', '#9db4e6', .8)}light("area", at=(-4.4,-5.2,5.0), look=(0,0,1), size=4, power=${n(mix(330, 250, dawn))}, color="${dawn ? '#ffe2c0' : '#a8b8d8'}")
light("area", at=(4.6,2.6,5.0), look=(0,0,0.8), size=2.4, power=${n(mix(1100, 200, dawn))}, color="${dawn ? '#ffc890' : '#8fa4d0'}")
${dawn ? `sund = sphere(3.2,segs=64,rings=40) | move(-3.6,48,${n(2.5 + 5.0 * dawn)}) | mat("sund", color="#fff0c8", emissive="#ffdf9a", emission=${n(9 * dawn)})\nlight("sun", dir=(0.50,-0.80,-0.26), power=${n(8 * dawn)}, color="#ffb869")\n` : ''}world(top="${dawn ? '#b0b4c4' : '#3a3f4c'}", horizon="${dawn ? '#ffc795' : '#5b606c'}", bottom="#3b3734", strength=${n(mix(.62, .42, dawn))}, fog=${n(mix(.030, .012, dawn))}, fog_color="${dawn ? '#f0c49c' : '#5a5f6b'}", fog_height=6)\n` }
// the burrow: a round hole under roots. glow = fire outside
export function burrow(o = {}) { const { glow = 1, fl = 1 } = o; return `_cave = sphere(1,segs=90,rings=60) | scale(2.3,2.6,1.75) | move(0,0.3,1.25)
_mouth = cyl(0.95,8,segs=72) | rot(62,0,0) | rot(0,0,-28) | move(1.5,3.4,2.7)
_front = box(12,8,12) | move(0,-5.3,0)
earth = box(9,9,7) | move(0,0.5,1.6) | cut(_cave) | cut(_mouth) | cut(_front) | mat("earthm", shader=noise, color="#6a4428", color2="#3a2415", scale=2.2, roughness=1, bump=1.6)
roots = join([tube(spline([(-2.2,0.2,2.5),(-1.3,0.9,2.35),(-0.5,1.5,2.75)],8),0.07,segs=16), tube(spline([(0.3,0.6,3.0),(0.5,0.9,2.3),(0.25,1.1,1.9)],8),0.045,segs=14), tube(spline([(-1.0,0.2,2.95),(-0.9,0.6,2.45),(-1.15,0.8,2.15)],8),0.04,segs=14), tube(spline([(1.9,0.3,1.9),(1.5,1.3,1.6),(0.9,2.1,1.9)],8),0.06,segs=16)]) | mat("rootm", color="#9a6c42", roughness=0.9)
nest = torus(0.72,0.20) | scale(1,1,0.7) | move(-0.10,0.55,-0.36) | mat("nestm", color="#a8854a", roughness=1) | fur(length=0.26, density=0.5, thick=0.012, lift=0.5, clump=0.2, curl=0.35, jitter=0.9, color="#8f6c36", tip="#dbbd7a")
floorb = sphere(1,segs=60,rings=40) | scale(2.1,2.3,0.25) | move(0,0.3,-0.55) | mat("earthm2", shader=noise, color="#5d3c23", color2="#3a2415", scale=3, roughness=1, bump=1)
light("spot", at=(3.2,6.6,6.2), look=(0.1,0.3,0.1), power=${n(5200 * glow * fl)}, angle=40, blend=0.5, radius=0.35, color="${glow > .5 ? '#ff8a3a' : '#8ea6d8'}")
light("area", at=(-2.2,-4.2,2.6), look=(0,0.3,0.5), size=2.4, power=150, color="#ffcf9e")
light("area", at=(2.0,-3.4,0.8), look=(0,0.3,0.5), size=1.4, power=60, color="#a9c0ff")
world(color="#4a3324", strength=0.6)\n` }
export const end = (cam, tar, size, spp, o = {}) => `camera(${P(cam)},${P(tar)},fov=${o.fov || 32},aperture=${n(o.ap ?? .10)},focus=${n(o.foc ?? Math.hypot(...cam.map((v, i) => v - tar[i])))})\nrender(size=(${size}), spp=${spp}, ground=false, exposure=${o.exp ?? 0}, tonemap=aces, bloom=0.3, lens=0.4, bounces=6)\n`;

export function shoot(p, g = 1) { if (g <= 0) return ''; const h = .62 * g, k = Math.min(1, g * 1.3); return `stemg = tube(spline([(0,0,-0.03),(0.02,0,${n(h * .5)}),(${n(.05 * (1 - g))},0,${n(h)})],8),[${Array.from({ length: 17 }, (_, i) => n(.022 - .010 * i / 16)).join(',')}],segs=16) | move(${p.map(n).join(',')}) | mat("stemg", color="#8fc04a", roughness=0.45, subsurface=0.5, sss_radius=0.03)
leafg = join([sphere(1,segs=40,rings=28) | scale(${n(.150 * k)},${n(.070 * k)},0.016) | move(${n(.135 * k)},0,0) | rot(0,${n(-28 - 30 * (1 - g))},0) | rot(0,0,q) | move(0,0,${n(h * .985)}) for q in (18,196)]) | move(${p.map(n).join(',')}) | mat("leafg", color="#7fc23a", roughness=0.38, clearcoat=0.3, subsurface=0.6, sss_radius=0.03)
crumb = join([icosphere(0.022+0.022*rand(k),1) | move(${n(p[0])}+0.16*cos(k*0.7)*(0.6+rand(k,1)),${n(p[1])}+0.13*sin(k*0.7)*(0.6+rand(k,1)),${n(p[2])}+0.01) for k in range(18)]) | mat("crumbm", color="#4a3a30", roughness=1)\n` }
export const beetle = (p, t) => `btb = sphere(0.085,segs=40,rings=28) | scale(0.85,1.25,0.62) | move(${p.map(n).join(',')}) | mat("beetm", color="#2b6a5a", metallic=0.5, roughness=0.18, clearcoat=1)
bth = sphere(0.045,segs=28,rings=18) | move(${n(p[0])},${n(p[1] - .115)},${n(p[2] - .005)}) | mat("beetd", color="#15211f", roughness=0.3, clearcoat=1)
btl = join([tube([(0,0,0),(q*0.085,0.05*j,${n(.02 + .012 * Math.sin(t * 20))}),(q*0.125,0.06*j,-0.045)],[0.007,0.006,0.004],segs=8) for q in (-1,1) for j in (-1,0,1)]) | move(${p.map(n).join(',')}) | mat("beetd", color="#15211f", roughness=0.3)\n`;
// a plant eater far away in the dust: three horns, lying down by d 0..1
export const tric = (p, d = 0, k = 1) => `_tb = sphere(1,segs=48,rings=32) | scale(2.5,1.3,1.35) | move(0,0,${n(mix(2.5, 1.1, d))})
_th = sphere(0.95,segs=40,rings=28) | scale(1.25,0.9,0.85) | move(-2.9,0,${n(mix(2.3, .7, d))})
_tf = sphere(1,segs=40,rings=28) | scale(0.28,1.25,1.25) | rot(0,-22,0) | move(-2.1,0,${n(mix(3.2, 1.6, d))})
_tl = join([tube([(x,y,${n(mix(2.2, .9, d))}),(x${d > .5 ? '-0.5' : ''},y,${n(mix(1.1, .4, d))}),(x${d > .5 ? '-1.0' : ''},y,0.1)],0.38,segs=20) for x in (-1.5,1.5) for y in (-0.7,0.7)])
_tt = tube([(2.0,0,${n(mix(2.6, 1.1, d))}),(3.4,0,${n(mix(1.9, .5, d))}),(4.4,0,${n(mix(1.3, .2, d))})],[0.7,0.38,0.08],segs=24)
trib = _tb | smooth_add(_th,0.5,voxel_size=0.11) | smooth_add(_tf,0.25,voxel_size=0.11) | smooth_add(_tl,0.3,voxel_size=0.11) | smooth_add(_tt,0.4,voxel_size=0.11) | smooth(60) | scale(${n(k)}) | move(${p.map(n).join(',')}) | mat("tricm", color="#3c3a3c", roughness=0.9)
trih = join([cone(0.16,0.02,1.5,segs=20) | rot(0,-62,0) | move(-3.5,y,${n(mix(3.1, 1.4, d))}) for y in (-0.45,0.45)]) | scale(${n(k)}) | move(${p.map(n).join(',')}) | mat("trihm", color="#8c8478", roughness=0.6)\n`;
