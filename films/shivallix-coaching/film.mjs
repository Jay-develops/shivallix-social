// the coaching film, one Bob 2.0 scene per frame
import fs from'fs';import{make,FOV}from'./anim.mjs';import*as X from'./set.mjs';export const ENGINE=2;
const A=make(JSON.parse(fs.readFileSync(new URL('./audio/cues.json',import.meta.url))));export const FPS=24,frames=Math.floor(A.T*FPS);
export function pipe(t,{size=[720,1280],spp=12}={}){const s=A.shot(t),[cam,tar,d]=A.cam(t),N=A.night(t),p=A.pho(t),pr=A.pen(t),sg=A.sig(t),m=A.ma(t),k=A.kid(t),b=A.brd(t);let o='smooth(50)\n'+X.room({night:N,glowAt:p&&N?[p.at[0],p.at[1],150*p.k]:null}).split('\n').filter(l=>!(!/^A/.test(s)&&/^(spli|dust|chal|chap|shav)/.test(l))&&!(s!=='A'&&s!=='A2'&&s!=='F'&&s!=='E'&&/^(bk|bp|bf|appl|aste|alea)\d* /.test(l)&&!'GK2'.includes(s))).join('\n');
 if(sg)o+=X.sign(sg);A.row(t).forEach((q,i)=>{if(q)o+=X.sign({...q,lo:i+1})});if(pr)o+=X.pencil(pr);if(m)o+=X.fluff(m);if(k)o+=X.fluff(k);if(b)o+=X.boards(...b);if(p)o+=X.phone(p);
 const wide='AFGKCJ'.includes(s[0]);return o+X.end(cam,tar,size,spp,{fov:FOV,ap:wide?.13:.0115*d,foc:d-(s==='B'||s==='I'||s==='H2'?.15:.75),exp:N?.70:.28})}
