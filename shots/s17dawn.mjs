import{M,n,k,mix,cam,VALLEY,ROCK}from'./env.mjs';import fs from'fs';
// sunrise on the edge: the cut rope, and nobody went back
const src=fs.readFileSync(new URL('../rope.env',import.meta.url),'utf8');
export const pipe=t=>{const q=k(t,-.4,6.6),w=t;return`T0 = 0\nsmooth(40)\nW = ${w.toFixed(4)}\n`+src+VALLEY(-210,150)+`world(hdri="tex/dawn.hdr", strength=1.0, rotation=0, fog=0.0011, fog_color="#d8956a")
sun(dir=(0.30,-0.94,-0.11), strength=2.6, color="#ffb27a")
light("area", at=(0.9,-1.4,1.3), look=(0.4,0,0.05), size=1.0, power=14, color="#ffd9b0")
`+cam([mix(.30,.38,q),mix(-.55,-1.05,q),mix(.20,.62,q)],[mix(.36,-.05,q),mix(.30,2.2,q),mix(.02,.50,q)],mix(38,52,q),.006,mix(.64,1.35,q))+`render(size=(1080,1920), spp=48, tonemap="agx", exposure=0.55, bloom=0.3, lens=0.4, ground=false)\n`};
