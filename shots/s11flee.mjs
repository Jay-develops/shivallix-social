import{M,P,mav,NIGHT,head,cam,out,FLOOR,k,mix,rnd,PO}from'./env.mjs';import*as S10 from'./s10sword.mjs';
// they run past his sword, back to the ropes
export const fires=t=>[[-1.8,4.2],[1.6,4.8]].map(([x,y],i)=>({p:P(x,y,0),seed:i,w:.16,h:.8,s:2.2,pw:.8}));
export const extra=()=>S10.extra(9);
const R=[[-1.2,.62,0],[-2.6,1.25,.3],[-3.6,.50,.62],[-4.6,1.55,.1],[-5.5,.85,.8],[-6.6,1.9,.45],[-7.3,.55,.2],[-8.4,1.3,.7]];
export const men=t=>R.map(([x,y,ph],i)=>mav(i,{pose:M.run(t*1.25+ph,{shout:0,lean:21,arm:i%3?PO.run:PO.low,look:i%2?-20:0,guard:i%2?{w:[.24,-.22,.22],n:[.8,.1,.5],e:[.75,-.8,-.4]}:undefined}),lod:i<4?0:1,at:P(x+3.9*t,y),yaw:90}));
export const pipe=t=>{const q=k(t,0,2.2);return head()+FLOOR(-6,7,-1.5,7)+`light("area", at=(-1.6,2.6,2.6), look=(0,0.8,0.4), size=0.8, power=80, color="#9db9ee")
light("area", at=(1.8,-0.9,1.5), look=(0,0.4,0.3), size=0.5, power=24, color="#ffa662")
`+NIGHT(.03,.25)+cam([mix(-.10,.10,q),-.92,.20],[.05,.6,.30],54,.007,.95)+out(.5)};
