import{M,n,k,mix,cam,VALLEY,ROCK}from'./env.mjs';import fs from'fs';import*as F from'./s15flag.mjs';
export const extra=t=>{const q=F.extra(t+9).flag,m=M.mesh();M.bake(m,q.m,[[-1,0,0],[0,1,0],[0,0,1]],[.98,-2.45,-3.0]);return{flag:{m,mat:q.mat}}};
// sunrise on the edge: the cut rope, and nobody went back
const src=fs.readFileSync(new URL('../rope.env',import.meta.url),'utf8');
export const pipe=t=>{const q=k(t,-.4,6.6),w=t;return`T0 = 0\nsmooth(40)\nW = ${w.toFixed(4)}\n`+src+VALLEY(-210,150).replace(/\n(river|trees|fires) = [^\n]*/g,'').replace('color="#232e1e", color2="#1b2419", snow=999','color="#4d3d42", color2="#4d3d42", emissive="#a87468", emission=0.42')+`near = terrain(1700, 420, 300, res=240, seed=9, octaves=7, ridged=true) | move(-60, 560, -240) | mat("hillA", color="#4d3d42", emissive="#a87468", emission=0.30, roughness=1)
far = terrain(3200, 700, 520, res=240, seed=21, octaves=7, ridged=true) | move(120, 1250, -300) | mat("hillB", color="#6b5a62", emissive="#d29c84", emission=0.62, roughness=1)
pole = tube([(0.95,3.0,-0.1),(0.95,3.0,2.45)], [0.036,0.027], segs=16) | mat("timber", color="#5b4028", roughness=0.8)
finial = sphere(0.055, segs=20, rings=14) | scale(1,1,1.5) | move(0.95,3.0,2.51) | mat("brass", color="#b98a3a", metallic=1, roughness=0.3)
#MEN
world(hdri="tex/dawn.hdr", strength=1.0, rotation=0)
sun(dir=(0.30,-0.94,-0.11), strength=2.6, color="#ffb27a")
light("area", at=(0.9,-1.4,1.3), look=(0.4,0,0.05), size=1.0, power=14, color="#ffd9b0")
`+cam([mix(.42,.66,q),mix(-.50,-1.25,q),mix(.20,.60,q)],[mix(.42,.28,q),mix(.12,1.0,q),mix(.04,.44,q)],mix(38,52,q),.006,mix(.64,1.35,q))+`render(size=(1080,1920), spp=48, tonemap="agx", exposure=0.55, bloom=0.3, lens=0.4, ground=false)\n`};
