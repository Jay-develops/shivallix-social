import{M,P,NIGHT,head,cam,out,VALLEY,k,mix,PO,arm,seq}from'./env.mjs';import fs from'fs';
// "now jump like cowards, or fight like Mavalas": the mouth follows the voice
let E=null;try{E=JSON.parse(fs.readFileSync(new URL('./mouth.json',import.meta.url)))}catch{}const mouth=t=>E?E[Math.min(E.length-1,Math.max(0,Math.round(t*24)))]:.5;
export const men=t=>{const m=Math.round(mouth(t)*4)/4,e=Math.sin(t*5.2)*3,up=k(t,3.6,4.3);return[{pose:M.stand({head:[4+e*.8,-1+m*3-3*up,Math.sin(t*3)*2],turn:-6+5*Math.sin(t*2.1),lean:5+3*Math.sin(t*2.6),shout:m,right:arm(seq(t,[[0,'low'],[4.3,'raise',.6]])),left:{w:M.mixv([.24,-.10,.34],[.30,-.02,.42],.5+.5*Math.sin(t*4)),x:[-.6,.7,.3],open:0,e:[.8,-.7,-.2]},wind:[.08,.02,-.03],breath:Math.sin(t*4)}),look:'suryaji',lod:-1,cloth:'#cbbd9f',wrap:'#7d2418',sweat:.4}]};
export const pipe=t=>{const q=k(t,-.2,4.8);return head()+`far = terrain(900, 300, 110, res=200, seed=9, octaves=7, ridged=true) | move(0, 420, -150) | mat("alpine", color="#39465a", color2="#2f3a4c", snow=999, roughness=1)
moon = sphere(17, segs=48, rings=30) | move(-46, 330, 62) | mat("moon", color="#e8eefc", emissive="#dfe8ff", emission=3.2)
light("area", at=(-1.0,-1.2,2.0), look=(0,0,1.6), size=0.36, power=${(19*(1+.12*Math.sin(t*15)+.08*Math.sin(t*29))).toFixed(2)}, color="#ffa05a")
light("area", at=(1.1,0.95,2.3), look=(0,0,1.6), size=0.7, power=44, color="#a9c2f5")
light("area", at=(1.2,-1.6,1.3), look=(0,0,1.6), size=1.0, power=2.6, color="#8fa6d0")
`+NIGHT(.004,.5)+cam([mix(.26,.06,q)+.004*Math.sin(t*31),mix(-1.42,-1.02,q),mix(1.52,1.56,q)],[mix(-.02,.0,q),-.03,mix(1.55,1.60,q)],36,.009,mix(1.36,.96,q))+out(.5)};
