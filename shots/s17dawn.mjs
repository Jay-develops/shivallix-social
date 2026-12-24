import{M,n,k,mix,cam,VALLEY,ROCK}from'./env.mjs';import fs from'fs';
// sunrise on the edge: the cut rope, and nobody went back
const src=fs.readFileSync(new URL('../rope.env',import.meta.url),'utf8');
export const pipe=t=>{const q=k(t,-.4,6.6),w=t;return`T0 = 0\nsmooth(40)\nW = ${w.toFixed(4)}\n`+src+VALLEY(-210,150)+`world(physical=3.2, sun=(-0.46,0.86,${mix(.045,.115,q).toFixed(4)}), sun_strength=1.15, strength=0.9, fog=0.0016, fog_color="#d9a07a", fog_height=60)
light("area", at=(0.9,-1.4,1.3), look=(0.4,0,0.05), size=1.0, power=7, color="#ffd9b0")
`+cam([mix(.34,-.10,q),mix(-.62,-1.30,q),mix(.17,.62,q)],[mix(.40,.30,q),mix(.08,1.4,q),mix(.055,.40,q)],mix(38,52,q),.006,mix(.64,1.35,q))+`render(size=(1080,1920), spp=48, tonemap="agx", exposure=0.1, bloom=0.3, lens=0.4, ground=false)\n`};
