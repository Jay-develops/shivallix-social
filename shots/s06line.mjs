import{CLIFF,M,mav,NIGHT,MOON,head,cam,out,ROCK,VALLEY,LADDER,k,mix,rnd}from'./env.mjs';
// one rope, one by one: the line of men from the side, the valley below
const D=M.basalt({seed:15,bed:2.3,amp:.62});let CC;export const extra=t=>{if(!CC){CC=M.face3d((x,y)=>-Math.max(D(x,y),-.62),-9,9,-15,9.5,1.02,.075)}return{cliff:{m:CC,mat:CLIFF()}}};
export const men=t=>[...Array(6)].map((_,i)=>mav(i,{pose:M.climb(.12+.58*t+[0,.37,.81,.15,.62,.4][i],{look:24}),at:[0,1.2-2.1*i,.30],lod:i<3?0:1}));
export const pipe=t=>{const q=k(t,-.5,4.8);return head()+LADDER(0,-.30,-16,9)+`_tu = [(-3+6*rand(i,41), -9+16*rand(i,42)) for i in range(40)]
grass = join([tube([(q[0],0.32,q[1]), (q[0]+0.10*(rand(j,i)-0.5), 0.22-0.05*rand(j,i+50), q[1]+0.10), (q[0]+0.34*(rand(j,i)-0.5), 0.12-0.12*rand(j,i+50), q[1]+0.06-0.10*rand(j,i+90))], [0.0045,0.0035,0.0008], segs=5) for i, q in zip(range(40), _tu) for j in range(16)]) | mat("drygrass", color="#8a7a45", roughness=0.9)
`+VALLEY(-150,-90)+MOON('(-0.62,0.62,-0.48)',3.0)+`light("area", at=(2.4,-2.6,3.4), look=(0,0,1.2), size=1.4, power=60, color="#8fb0ea")\nlight("area", at=(0.4,-0.6,9.5), look=(0,-0.1,2.0), size=0.6, power=90, color="#ffb070")\n`+NIGHT(.0035,1.0,'night',120)+cam([mix(3.0,2.5,q),mix(-2.5,-2.9,q),mix(.9,3.6,q)],[-.15,-.25,mix(1.0,1.9,q)],52,.005,3.6)+out(.55)};
