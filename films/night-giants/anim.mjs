export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lin = (t, a, b) => cl((t - a) / (b - a)), ss = x => x * x * (3 - 2 * x), io = (t, a, b) => ss(lin(t, a, b)), out = (t, a, b) => 1 - (1 - lin(t, a, b)) ** 3, mix = (a, b, k) => a + (b - a) * k, mx = (a, b, k) => a.map((v, i) => mix(v, b[i], k)), PI = Math.PI;
export function make(C) { const Q = C.cues, c = Q.map(q => q.s), T = C.dur, w = (i, n) => Q[i].words[n].s;
  // shots: [name, start]. Every cut has a reason: a new fact, a new place, or a new feeling
  const S = [['run', 0], ['meet', 1.55], ['her', c[1]], ['him', c[2]], ['sky', c[3]], ['burn', c[4]], ['roar', c[5]], ['dive', c[6] - .1], ['hole', c[6] + .95], ['out', c[7] - .15], ['dust', c[8]], ['fall', w(8, 9) - .2], ['last', c[9]], ['mtn', c[10]], ['bug', w(10, 4) - .1], ['long', c[11]], ['dawn', c[12] - .1], ['shoot', w(12, 2) + .35], ['least', c[13]], ['pups', c[14] - .15]];
  const shot = t => { let k = 0; while (k < S.length - 1 && t >= S[k + 1][1]) k++; return [S[k][0], S[k][1], k < S.length - 1 ? S[k + 1][1] : T] };
  const blink = (t, L) => Math.max(0, ...L.map(b => 1 - Math.abs(t - b - .07) / .09)), BL = [4.9, 6.6, 19.4, 22.2, 33.9, 37.6, 40.3, 42.1, 44.6, 48.0, 50.4];
  const shake = (t, a, g = .08) => { const e = t - a; return e > 0 ? g * Math.exp(-e * 5) * Math.sin(e * 60) : 0 }, STEP = .95, STEP2 = 2.15;
  return { c, T, w, S, shot, blink: t => blink(t, BL), shake, STEP, STEP2, FLASH: w(3, 4), IMP: w(3, 5) + .95, EYE: c[9] + 2.5 } }
