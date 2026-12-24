import{M}from'./env.mjs';import fs from'fs';
// the hook: the talwar comes down on the rope. Fist and talwar share one space: grip along x, edge down (Bob's z)
const src=fs.readFileSync(new URL('../rope1.env',import.meta.url),'utf8');let C;
export const extra=t=>{if(!C){const f=(q,R)=>{const m=M.mesh();M.bake(m,q,R,[0,0,0]);return m},H=M.hand(0,.0019),T=M.talwar(),RH=[[1,0,0],[0,-1,0],[0,0,1]],RT=[[1,0,0],[0,0,-1],[0,1,0]];C={hand:{m:f(H,RH),mat:'smooth(80) | swd() | tex(1.0)'},nails:{m:f(H.nails,RH),mat:'smooth(60) | swd() | mat("nail", color="#a87a62", roughness=0.35)'},steel:{m:f(T.steel,RT),mat:'smooth(40) | swd() | mat("steel", color="#d5dae0", metallic=1, roughness=0.20, rough_var=0.4, wear=0.5, round=0)'},brass:{m:f(T.brass,RT),mat:'smooth(50) | swd() | mat("brass", color="#a87c34", metallic=1, roughness=0.34, rough_var=0.5, dirt=0.5)'}}}return C};
export const pipe=t=>src.replace('T0 = 0','T0 = '+t.toFixed(5));
