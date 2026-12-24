import{M,n,k,mix,cam,VALLEY,ROCK}from'./env.mjs';import fs from'fs';import*as F from'./s15flag.mjs';
export const extra=t=>{const q=F.extra(t+9).flag,m=M.mesh();M.bake(m,q.m,[[-1,0,0],[0,1,0],[0,0,1]],[.98,-1.72,-4.6]);return{flag:{m,mat:q.mat}}};
// sunrise on the edge: the cut rope, and nobody went back
const src=fs.readFileSync(new URL('../rope.env',import.meta.url),'utf8');
export const pipe=t=>{const q=k(t,-.4,6.6),w=t;return`T0 = 0\nsmooth(40)\nW = ${w.toFixed(4)}\n`+src+VALLEY(-210,150)+`far = terrain(1700, 420, 190, res=220, seed=9, octaves=7, ridged=true) | move(-60, 640, -225) | mat("alpine", color="#7b6470", color2="#6a5864", snow=999, roughness=1)
pole = tube([(0.95,4.6,-0.1),(0.95,4.6,3.30)], [0.036,0.027], segs=16) | mat("timber", color="#5b4028", roughness=0.8)
finial = sphere(0.055, segs=20, rings=14) | scale(1,1,1.5) | move(0.95,4.6,3.36) | mat("brass", color="#b98a3a", metallic=1, roughness=0.3)
#MEN
world(hdri="tex/dawn.hdr", strength=1.0, rotation=0)
sun(dir=(0.30,-0.94,-0.11), strength=2.6, color="#ffb27a")
light("area", at=(0.9,-1.4,1.3), look=(0.4,0,0.05), size=1.0, power=14, color="#ffd9b0")
`+cam([mix(.42,.66,q),mix(-.50,-1.25,q),mix(.20,.60,q)],[mix(.42,.28,q),mix(.12,1.0,q),mix(.04,.44,q)],mix(38,52,q),.006,mix(.64,1.35,q))+`render(size=(1080,1920), spp=48, tonemap="agx", exposure=0.55, bloom=0.3, lens=0.4, ground=false)\n`};
