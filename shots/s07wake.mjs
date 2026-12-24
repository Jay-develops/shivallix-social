import{STONE,M,P,foe,NIGHT,MOON,head,cam,out,FLOOR,WALL,MERLON,k,mix,rnd,PO,arm,mp}from'./env.mjs';
// torches blaze up one after another: the garrison is awake
const F=[[0,1.0,.12],[-.95,1.9,.42],[1.05,2.2,.72],[-1.9,3.2,.95],[2.0,3.6,1.15],[-.1,3.9,1.35],[-3.0,4.6,1.5],[3.1,5.0,1.62],[1.0,5.6,1.75],[-1.2,6.0,1.9]];
export const men=t=>F.map(([x,y,a],i)=>{const on=k(t,a,a+.22)*(1+.5*Math.exp(-Math.max(0,t-a)*4)),r=k(t,a+.15,a+.7),w=Math.max(0,t-a-.5);return foe(i,{pose:M.stand({turn:-10+8*Math.sin(i),lean:4*r,shout:t>a+.45&&i%2===0?1:0,head:[8*Math.sin(i*2),0,0],left:{w:M.mixv([.26,-.30,.22],[.36,.26,.24],r),x:[.12,.96,.12],wx:1,torch:1,open:0,e:[1,-.4,-.3]},right:arm(mp(PO.low,i%3?PO.point:PO.raise,k(t,a+.35,a+.85)))}),lod:i<2?0:1,at:P(x,y-w*.75),yaw:-4+8*rnd(i),fire:on})});
export const pipe=t=>{const q=k(t,-.2,3.6);return head()+FLOOR(-6,6,-3,11)+MERLON+WALL('wall',-14,14,10.5,3.2,4.2,undefined)+`hall = join([box(6,3,4.6,z0=0) | move(-7.2,8.2,0), box(5,3,3.8,z0=0) | move(7.4,7.6,0)]) | ${STONE()}
light("area", at=(-1.2,-3.2,2.8), look=(0,1.5,1.4), size=0.9, power=${(55*k(t,.1,1.4)).toFixed(1)}, color="#ff9c58")
`+MOON('(0.62,0.52,-0.60)',.55)+NIGHT(.018,.8)+cam([mix(-.25,.15,q),mix(-1.9,-2.9,q),mix(1.25,1.05,q)],[0,2,mix(1.55,1.45,q)],50,.007,mix(2.9,3.1,q))+out(.45)};
