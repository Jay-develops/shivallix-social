import{M,ss}from'./env.mjs';import fs from'fs';const U=t=>.30+.62*t;
export const men=t=>[[0,0,26,'#d2c19c','#b9703a',0],[.37,-2.4,24,'#bfae8a','#8c2c18',0],[.81,-4.8,20,'#ccb994','#c9b58e',1]].map(([o,z,look,c,w,lod],i)=>({pose:M.climb(U(t)+o,{look}),at:[0,z,.30],cloth:c,wrap:w,lod,seed:i+1,look:'man'}));
const src=fs.readFileSync(new URL('../climb.env',import.meta.url),'utf8');export const pipe=t=>src.replace('T0 = 0','T0 = '+t);
