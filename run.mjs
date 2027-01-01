// node run.mjs "<film> <start> <step> <count> <w> <spp>" : renders frames of films/<film>/film.mjs with Bob -> out/<film>/00000.jpg
import fs from 'fs'; import { spawnSync } from 'child_process';
const [film, a, st, n, W, spp] = process.argv[2].split(' '), F = await import(`./films/${film}/film.mjs`), out = `out/${film}`; fs.mkdirSync(out, { recursive: true }); let bad = 0;
for (let k = 0; k < +n; k++) { const f = +a + k * +st; if (f >= F.frames) break; const T0 = Date.now(); fs.writeFileSync('s.pipe', F.pipe(f / F.FPS, { size: [+W, Math.round(+W * 16 / 9 / 2) * 2], spp: +spp }));
  const r = spawnSync(F.ENGINE === 2 ? './bob2' : './bob', ['eval', '-q', '--render', 's.png', 's.pipe'], { encoding: 'utf8', cwd: process.cwd() }); if (r.status !== 0 || !fs.existsSync('s.png')) { bad++; console.log('FAILED', f, (r.stdout + r.stderr).slice(-300)); continue }
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', 's.png', '-q:v', '1', '-qmin', '1', `${out}/${String(f).padStart(5, '0')}.jpg`], { stdio: 'inherit' }); fs.unlinkSync('s.png'); console.log(f, ((Date.now() - T0) / 1000).toFixed(0) + 's') }
if (bad) process.exitCode = 1;
