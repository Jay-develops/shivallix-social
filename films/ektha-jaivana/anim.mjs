// clock and cameras of the Jaivana film, shared by the ray tracer (film.mjs) and the text layer (scene.js). z up, metres.
export const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lin = (t, a, b) => cl((t - a) / (b - a)), ss = x => x * x * (3 - 2 * x), io = (t, a, b) => ss(lin(t, a, b)), mix = (a, b, k) => a + (b - a) * k, h1 = i => { const q = Math.sin(i * 127.1) * 43758.5453; return q - Math.floor(q) };
export function make(C) { const c = C.cues.map(q => q.s), e = C.cues.map(q => q.e), T = C.dur, w = (i, n) => C.cues[i].words[n].s, BOOM = e[10] + .12, FALL = w(1, 2) + .1, P = (k, a, b) => a.map((v, i) => mix(v, b[i], k));
  // shot: name, start, end, camera from, camera to  [px,py,pz, lx,ly,lz, fov, aperture]
  const S = [
    ['fire', 0, c[1], [9.6, -2.3, 3.3, 2.6, 0, 2.55, 36, .01], [11.0, -3.0, 3.6, 2.6, 0, 2.5, 36, .01]],
    ['pond', c[1], c[2], [0, -34, 24, 0, 1, 1.5, 34, 0], [0, -29, 21, 0, 0, 0, 34, 0]],
    ['muzzle', c[2], c[3], [6.7, -1.0, 2.9, 3.4, 0, 2.62, 26, .03], [5.6, -.62, 2.8, 3.4, 0, 2.66, 26, .03]],
    ['fort', c[3], c[6], [150, -150, 46, 10, 10, 22, 30, 0], [118, -160, 38, 6, 8, 22, 30, 0]],
    ['side', c[6], c[8], [4.5, -21.5, 2.6, .35, 0, 2.1, 34, .02], [12.5, -17.2, 3.7, .5, 0, 2.0, 34, .02]],
    ['load', c[8], c[10], [-1.3, -8.3, 1.9, -.42, -2.6, .95, 40, .02], [.5, -8.0, 1.6, -.2, -2.6, .85, 38, .02]],
    ['fuse', c[10], BOOM, [-4.3, -2.3, 3.3, -2.0, 0, 2.15, 28, .012], [-3.4, -1.6, 2.95, -2.1, 0, 2.18, 28, .012]],
    ['boom', BOOM, c[11], [7.6, -13.5, 3.5, 4.7, 0, 2.9, 38, .01], [8.6, -14.6, 3.8, 5.3, 0, 3.1, 38, .01]],
    ['quiet', c[11], c[12], [-6.2, -5.2, 3.7, .8, 0, 2.0, 34, .02], [-5.2, -5.8, 3.3, .8, 0, 2.0, 34, .02]],
    ['map', c[12], c[14], [-3.1, -1.3, 2.7, 1.25, 0, .22, 38, 0], [-3.0, -.5, 3.1, 1.35, 0, .2, 38, 0]],
    ['map', c[14], c[15], [-3.0, -.5, 3.1, 1.35, 0, .2, 38, 0], [-2.7, .1, 3.2, 1.45, 0, .2, 38, 0]],
    ['pond', c[15], c[16], [6, -27, 17, 0, 0, 0, 32, 0], [2, -25, 19, 0, 0, 0, 32, 0]],
    ['dusk', c[16], T + .01, [9.0, -7.6, 1.5, .6, 0, 2.2, 36, .01], [9.9, -3.4, 2.7, 2.2, 0, 2.5, 36, .01]]];
  const shot = t => { const s = S.find(q => t < q[2]) || S.at(-1), k = lin(t, s[1], s[2]), v = P(s[0] === 'fire' || s[0] === 'boom' ? 1 - (1 - k) ** 2 : ss(k) * .5 + k * .5, s[3], s[4]), b = s[0] === 'fire' ? t + .06 : s[0] === 'boom' ? t - BOOM : 9, q = b < 1 ? .13 * Math.exp(-b * 5) : 0; v[0] += q * Math.sin(t * 71); v[2] += q * Math.sin(t * 93 + 1); v[5] += q * .5 * Math.sin(t * 83); return { name: s[0], i: S.indexOf(s), k, a: s[1], b: s[2], cam: v, since: b } };
  const prj = (v, p) => { const [x, y, z, X, Y, Z, f] = v, d = [X - x, Y - y, Z - z], L = Math.hypot(...d), F = d.map(q => q / L), r = [F[1], -F[0], 0], rl = Math.hypot(...r), Rr = r.map(q => q / rl), U = [Rr[1] * F[2] - Rr[2] * F[1], Rr[2] * F[0] - Rr[0] * F[2], Rr[0] * F[1] - Rr[1] * F[0]], o = [p[0] - x, p[1] - y, p[2] - z], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], D = dt(o, F), h = 960 / Math.tan(f * Math.PI / 360); return [540 + dt(o, Rr) / D * h, 960 - dt(o, U) / D * h, D] };
  return { c, e, T, w, BOOM, FALL, shot, prj, KM: [[11, c[13], 6], [22, 0, 0], [35, 0, 0]], MUZ: [3.62, 0, 2.68] } }
