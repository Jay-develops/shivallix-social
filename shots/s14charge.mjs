import{STONE,M,P,mav,NIGHT,MOON,head,cam,out,FLOOR,WALL,MERLON,k,mix,rnd,PO,mp,cl,ss}from'./env.mjs';
// Har Har Mahadev
const RATE=.62/.66,ez=(t,a,b)=>ss((t-a)/(b-a)),act=(i,t)=>{if(i===0){let p=mp(PO.low,PO.raise,ez(t,.12,.52));p=mp(p,PO.cock,ez(t,1.9,2.35));return mp(p,PO.chop,ez(t,2.6,3.0))}const d=.08+.5*rnd(i,31),q=i%5;return mp(q===2?PO.point:PO.low,q===3?PO.cock:PO.raise,ez(t,d,d+.4))};
const L=[[.06,0]];for(let r=0;r<6;r++){const c=4+Math.min(r,2);for(let j=0;j<c;j++){const i=L.length;L.push([r===0?[-1.95,-1.02,1.10,2.05][j]:(j-(c-1)/2)*(1.30+.07*r)+(rnd(i,1)-.5)*.42,r===0?[1.6,.95,1.15,1.8][j]:1.7+r*1.45+(rnd(i,2)-.5)*.8])}}
const lead=t=>.6-M.STRIDE*RATE*t;
const FI=[...Array(6)].map((_,i)=>({p:[1.3+i*.95+rnd(i)*.4,17.3+rnd(i,2)*1.4,1.9],w:1.25,h:4.0+1.6*rnd(i,5)}));
export const extra=t=>{const o={},add=(key,mat,mk)=>{const m=M.mesh();FI.forEach((f,i)=>M.bake(m,mk(f,i),[[1,0,0],[0,1,0],[0,0,1]],P(...f.p)));o[key]={m,mat}};add('fireA','mat("fireA", color="#ff6a1e", emissive="#ff4a0c", emission=1.5)',(f,i)=>M.blaze(t,i,f.w,f.h,16));add('fireB','mat("fireB", color="#ffa040", emissive="#ff8322", emission=4.2)',(f,i)=>M.blaze(t,i+40,f.w*.72,f.h*.62,12,1));add('ember','mat("ember", color="#ffb060", emissive="#ff7a22", emission=16)',(f,i)=>M.embers(t,i,f.w,f.h,34));return o};
export const men=t=>L.map(([x,y],i)=>{const v=1+(i?.08*(rnd(i,4)-.5):0);return{...(i?mav(i):{look:'suryaji',cloth:'#cbbd9f',wrap:'#7d2418',sweat:.4}),pose:M.run(t*RATE*v+(i?rnd(i,3):.02),{arm:act(i,t),shout:i%6===5?0:1,look:i?(rnd(i,8)-.5)*16:-3,lean:15+5*rnd(i,9)}),lod:i===0?-1:i<5?0:i<11?1:2,at:P(x,y+lead(t)-M.STRIDE*RATE*t*(v-1)),yaw:0,seed:i}});
export const pipe=t=>{const y=lead(t),q=k(t,0,3.2);return head()+FLOOR(-7,7,-13,10)+MERLON+WALL('wall',-24,24,20,4.6,5.6,undefined)+`tower = join([cyl(3.0, 9, segs=48, z0=0) | move(x, 20.5, 0) for x in (-8,9.5)]) | ${STONE()}
hut = box(6.4,3,2.4,z0=0) | move(4.2,18.4,0) | mat("timber", color="#2c1d12", roughness=1)
light("area", at=(4.2,15.2,5.4), look=(0,${(y+1).toFixed(3)},0.8), size=(5,4), power=${(5200*(1+.10*Math.sin(t*11)+.07*Math.sin(t*23))).toFixed(0)}, color="#ff8a3e")
light("area", at=(2.4,${(y-2.2).toFixed(3)},2.3), look=(0,${y.toFixed(3)},1.4), size=0.7, power=120, color="#ffa662")
light("area", at=(-3.2,${(y+1.0).toFixed(3)},3.4), look=(0,${y.toFixed(3)},1.2), size=1.0, power=90, color="#9db9ee")
`+NIGHT(0,.55)+cam([mix(-.52,-.24,q)+.007*Math.sin(t*41),y-mix(3.7,2.7,q),.62+.06*t+.007*Math.sin(t*53)],[-.06,y+1.5,1.36],47,.006,mix(3.6,2.6,q))+out(.5)};
