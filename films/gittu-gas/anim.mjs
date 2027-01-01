// timing, acting and camera. Used by the 3D film, the text layer and the sound.
export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lin = (t, a, b) => cl((t - a) / (b - a)), ss = x => x * x * (3 - 2 * x), io = (t, a, b) => ss(lin(t, a, b)), out = (t, a, b) => 1 - (1 - lin(t, a, b)) ** 3, mix = (a, b, k) => a + (b - a) * k, PI = Math.PI, FOV = 38;
const mv = (k, a, b) => a.map((v, i) => mix(v, b[i], k)), orb = ([x, y, z, az, el, d]) => { az *= PI / 180; el *= PI / 180; return [[x + d * Math.sin(az) * Math.cos(el), y - d * Math.cos(az) * Math.cos(el), z + d * Math.sin(el)], [x, y, z]] };
const WHO = 'gsgsgsgsgggsgggsgsg'; export const GX = -.17, GY = -.42, SX = .21, SZ = .98;
export function make(C) { const Q = C.cues, c = Q.map(q => q.s), T = C.dur, w = (i, n) => Q[i].words[n].s, e = (i, n) => Q[i].words[n].e;
  const INN = 14.75, SP = 15.95, BOOM = w(10, 5) + .22, BACK = c[11] - .12, K0 = w(12, 3) + .35, K1 = c[13] - .35;
  const talk = (t, who) => { for (let i = 0; i < Q.length; i++) if (WHO[i] === who) for (const q of Q[i].words) if (t >= q.s - .02 && t < q.e + .05) return (.35 + .65 * Math.abs(Math.sin((t - q.s) * 15 + 1))) * Math.min(1, (t - q.s + .06) * 14, (q.e + .09 - t) * 14); return 0 };
  const shot = t => t < c[1] ? 'A' : t < c[2] ? 'B' : t < c[3] ? 'C' : t < c[4] ? 'D' : t < c[5] ? 'E' : t < c[6] ? 'F' : t < w(6, 2) + .35 ? 'G' : t < INN ? 'G2' : t < c[10] ? 'H' : t < BACK ? 'I' : t < c[12] ? 'J' : t < c[13] ? 'K' : t < c[14] ? 'L' : t < c[15] ? 'M' : t < c[16] ? 'N' : t < c[17] ? 'O' : 'P';
  const FACE = (x, z, d, az = 8, el = 2) => [x, GY - .1, z, az, el, d], SW = (d, az = -10, el = -3, z = SZ) => [SX, -.06, z, az, el, d];
  const cam = t => { const s = shot(t); let v;
    if (s === 'A') v = mv(out(t, 0, 1.1), [-.01, -.3, .60, 5, -2, 2.25], [.01, -.3, .62, 4, -2, 2.50]);
    else if (s === 'B') v = mv(lin(t, c[1], c[2]), SW(.86, -16, -6), SW(.74, -9, -4));
    else if (s === 'C') v = mv(io(t, c[2], c[3]), [GX + .03, GY - .05, .40, 14, 4, 1.35], [GX + .03, GY - .05, .43, 7, 6, 1.18]);
    else if (s === 'D') v = mv(lin(t, c[3], c[4]), SW(.66, 12, 2), SW(.60, 7, 1));
    else if (s === 'E') v = mv(out(t, c[4], c[4] + .5), [GX, GY - .05, .38, 0, 2, 1.45], [GX, GY - .1, .385, 0, 1, .92]);
    else if (s === 'F') v = mv(io(t, c[5], c[6]), SW(.95, -14, -2, SZ - .02), SW(.70, -6, 0, SZ - .01));
    else if (s === 'G') v = mv(lin(t, c[6], c[6] + 1.2), [GX + .03, GY - .05, .39, 20, 2, 1.12], [GX + .03, GY - .05, .39, 17, 2, 1.04]);
    else if (s === 'G2') v = mv(io(t, w(6, 2) + .35, INN), SW(.95, 0, 0), [SX, -.05, SZ - .01, 0, 0, .13]);
    else if (s === 'H') { const L = [[INN, [0, 0, .12, -30, 15, 6.6]], [SP - .15, [.66, 0, -.16, -6, 7, 3.1]], [c[7], [.72, 0, -.20, 4, 7, 2.55]], [c[8], [.70, 0, -.18, 8, 7, 2.7]], [c[8] + .75, [.16, 0, .22, 16, 12, 5.6]], [c[9], [.16, 0, .20, 10, 11, 5.4]], [c[9] + .7, [.70, 0, -.20, -4, 6, 2.5]], [c[10], [.72, 0, -.20, -9, 6, 2.2]]]; let i = 0; while (i < L.length - 2 && t >= L[i + 1][0]) i++; v = mv(io(t, L[i][0], L[i + 1][0]), L[i][1], L[i + 1][1]) }
    else if (s === 'I') v = mv(io(t, c[10], BOOM), [.01, -.25, .62, -7, 0, 2.62], [.01, -.25, .61, -3, -1, 2.38]);
    else if (s === 'J') v = mv(lin(t, BACK, c[12]), SW(.64, -6, -4), SW(.56, -6, -4));
    else if (s === 'K') v = mv(io(t, c[12], K0), [GX, GY - .03, .44, 12, 14, 1.35], [GX + .01, GY - .02, .455, 15, 24, 1.16]);
    else if (s === 'L') v = mv(io(t, c[13], c[14]), [-.27, -.25, .645, -5, 1, 2.8], [-.24, -.25, .635, 2, 0, 3.0]);
    else if (s === 'M') v = mv(lin(t, c[14], c[15]), [GX + .02, GY - .05, .45, 5, 4, 1.62], [GX + .02, GY - .05, .45, 2, 4, 1.50]);
    else if (s === 'N') v = mv(lin(t, c[15], c[16]), SW(.62, -4, 9), SW(.54, -4, 9));
    else if (s === 'O') v = mv(out(t, c[16], c[16] + .35), [GX, GY - .05, .38, 0, 2, 1.25], [GX, GY - .1, .385, 0, 0, .88]);
    else v = mv(io(t, c[17], T), [.01, -.25, .405, 5, 0, 2.48], [.01, -.25, .395, 1, 0, 2.58]);
    const [a, b] = orb(v); return [a, b, v[5]] };
  const hop = (t, a, h = .05, d = .34) => { const k = (t - a) / d; if (k < -.3 || k > 1.7) return [0, 1]; if (k < 0) return [0, 1 - .10 * Math.sin((k + .3) / .3 * PI / 2)]; if (k < 1) return [4 * h * k * (1 - k), 1 + .07 * Math.sin(k * PI)]; const q = k - 1; return [0, 1 - .10 * Math.exp(-q * 6) * Math.cos(q * 14)] };
  const BL = [1.7, 6.0, 8.6, 13.9, 26.7, 30.9, 33.4, 36.6, 39.3, 41.6], BS = [3.4, 8.3, 11.8, 25.9, 31.6, 36.7, 38.9, 41.0], blink = (t, L) => Math.max(0, ...L.map(b => 1 - Math.abs(t - b - .07) / .09));
  const g = t => { const s = shot(t), o = { look: [.62, .72], lid: .18, tilt: 15, lean: 0, dz: 0, sz: 1, dx: 0, turn: 0, fear: 1 }; let H = [0, 1]; const h = (...a) => { const q = hop(t, ...a); H = [H[0] + q[0], H[1] * q[1]] };
    if (s === 'A') { h(.10, .07, .36); h(w(0, 4), .05, .3); o.lid = .02; o.look = t < w(0, 2) ? [.1, .1] : [.62, .72]; o.lean = 5 * Math.sin(t * 9) * Math.exp(-t * 1.4) }
    else if (s === 'C') { h(c[2], .05, .3); o.look = t < w(2, 1) ? [.6, .7] : t < w(2, 4) ? [.1, 1] : [.05, .12]; o.lid = t > w(2, 1) ? .17 : .03; o.tilt = 17; o.lean = -4 * io(t, w(2, 1), w(2, 2)) }
    else if (s === 'E') { h(c[4], .06, .32); h(w(4, 2), .05, .3); o.look = [.1, .12]; o.lid = 0; o.tilt = 8 }
    else if (s === 'G') { o.look = [.75, .6]; o.lid = .46; o.tilt = -8; o.fear = 0; o.lean = -3 }
    else if (s === 'I') { o.look = [.2 * Math.sin(t * 7), .1]; o.lid = 0; o.fear = 1.6 }
    else if (s === 'K') { const k = io(t, K0 - .5, K0); o.look = [mix(.1, .12, k), mix(.1, 1, k)]; o.lid = t > K0 ? 1.0 + .05 * Math.sin(t * 20) : .12; o.tilt = t > K0 ? -5 : 12; if (t > K1) { o.lid = .05; o.tilt = 8; o.look = [.05, .1] } o.fear = t > K1 ? 0 : 1; h(K1, .03, .30) }
    else if (s === 'L') { const k = io(t, c[13] + .2, c[13] + .6); o.look = t < w(13, 4) ? [mix(.1, -.72, k), mix(.1, .62, k)] : [.1, .1]; o.lid = .06; o.tilt = 6; o.fear = 0; h(w(13, 5), .05, .32) }
    else if (s === 'M') { o.look = [.04, .10]; o.lid = .08; o.tilt = -2; o.fear = 0; o.lean = 3 * Math.sin((t - c[14]) * 2.2) }
    else if (s === 'O') { h(c[16] - .02, .07, .34); o.look = [.1, .15]; o.lid = 0; o.tilt = -18; o.fear = 0 }
    else if (s === 'P') { o.look = t < c[18] ? [.5, .6] : [.05, .08]; o.lid = .14; o.tilt = 0; o.fear = 0; o.lean = 2.5 * Math.sin((t - c[17]) * 2.6); h(c[18], .035, .3); h(w(18, 3), .035, .3) }
    o.lid = Math.max(o.lid, blink(t, BL)); o.dz = H[0]; o.sz = H[1]; o.dx = .0016 * o.fear * Math.sin(t * 61); o.open = talk(t, 'g'); o.knob = t < K0 ? 0 : t >= K1 && t < c[13] + 99 ? 1 : .32 * io(t, K0, K0 + .30) + .30 * io(t, K0 + .55, K0 + .85) + .38 * io(t, K1 - .25, K1); return o };
  const sw = t => { const s = shot(t), o = { look: [-.55, -.72], lid: .30, tilt: -11, smile: 1, press: 0, bob: 0, fear: 0 }, tk = talk(t, 's');
    if (s === 'B') { o.look = [.05, .05]; o.lid = .16; o.tilt = -4; o.bob = .006 * Math.abs(Math.sin((t - c[1]) * 9)) } else if (s === 'D') { o.look = t < w(3, 2) ? [-.6, -.7] : [.1, .05]; o.lid = .44; o.tilt = -16; o.smile = 1.3 } else if (s === 'F') { o.look = t < w(5, 1) ? [.0, -.2] : [0, -1]; o.lid = .05; o.tilt = 12; o.smile = -.15 } else if (s === 'G2') { const k = lin(t, w(6, 2) + .35, INN); o.look = [0, mix(-.9, .05, k)]; o.lid = 0; o.tilt = 14; o.smile = -.5 }
    else if (s === 'I' || s === 'J') { o.look = s === 'J' ? [.05, .05] : [-.5, -.6]; o.lid = 0; o.tilt = 20; o.smile = -1.1; o.fear = 1 } else if (s === 'L') { o.look = [-.85, .25]; o.lid = .05; o.tilt = 8; o.smile = .3 } else if (s === 'N') { o.look = [.04, .10]; o.lid = .10; o.tilt = 22; o.smile = .9; o.bob = .003 * Math.sin(t * 9) } else if (s === 'P') { o.look = t < c[18] ? [.04, .04] : [-.55, -.7]; o.lid = .12; o.tilt = -3; o.smile = 1.2; o.bob = t < c[18] ? .005 * Math.abs(Math.sin((t - c[17]) * 8)) : 0 }
    o.lid = Math.max(o.lid, blink(t, BS)); o.open = tk; o.press = .25 * tk; return o };
  // how much gas lies in the room, how far the window is open, the imagined fire
  const gas = t => t < c[10] ? .55 : t < K1 ? 1 : 1 - io(t, c[13] + .5, c[14] + .4), win = t => t < c[13] ? 0 : out(t, w(13, 1), w(13, 2) + .5), fire = t => t >= BOOM && t < BACK ? t - BOOM : -1;
  // inside the switch: gap between the contacts, and when it sparks
  const PR = [[c[8] + 1.35, c[8] + 2.0], [c[9] + .25, c[9] + .75], [c[9] + 1.0, c[9] + 1.5]], gap = t => t < SP ? (t < SP - .45 ? 0 : .05 * ss(lin(t, SP - .45, SP))) : t < c[8] + .2 ? .05 + .17 * lin(t, SP, c[8]) : Math.max(0, ...PR.map(([a, b]) => t >= a && t < b ? .24 * Math.sin((t - a) / (b - a) * PI) : 0)), spark = t => (t >= SP && t < SP + .85) || (t >= w(7, 1) - .05 && t < w(7, 1) + .55) || PR.some(([a, b]) => (t >= a + .02 && t < a + .20) || (t >= b - .14 && t < b - .02));
  const prj = (t, p) => { const [a, b] = cam(t), f = b.map((v, i) => v - a[i]), L = Math.hypot(...f), F = f.map(v => v / L), r0 = [F[1], -F[0], 0], rl = Math.hypot(...r0), R = r0.map(v => v / rl), U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]], d = p.map((v, i) => v - a[i]), dt = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2], z = dt(d, F), s = 960 / Math.tan(FOV / 2 * PI / 180) / Math.max(.02, z); return [540 + dt(d, R) * s, 960 - dt(d, U) * s, s, z] };
  return { c, T, w, e, shot, cam, g, sw, gas, win, fire, gap, spark, prj, INN, SP, BOOM, BACK, K0, K1, PR } }
