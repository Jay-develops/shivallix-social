import{STONE,M,P,mav,foe,NIGHT,MOON,head,cam,out,ROCK,CLIFF,WALL,MERLON,VALLEY,k,mix,rnd}from'./env.mjs';
// up the black rock to the wall and its torches
const H=62,D=M.basalt({seed:4,bed:4.6,amp:1.5});const BU=[...Array(78)].map((_,i)=>{const x=-24+48*rnd(i,11),z=i<26?49.9:48-56*rnd(i,12);return[x,i<26?-1.2-2.4*rnd(i,13):-(4.2+D(x,z))+.1,z]});let CC;export const extra=t=>({cliff:{m:CC||=M.face3d(D,-34,34,-14,50,4.2,.20),mat:CLIFF()}});export const fires=t=>[...Array(13)].map((_,i)=>({p:P(-21+3.5*i+rnd(i),-.05,H+1.35),seed:i,w:.13,h:.75,s:2.0,pw:1.2}));
export const torchPower=1.1;
export const men=t=>[...Array(9)].map((_,i)=>foe(i,{pose:M.stand({right:{w:[.30,-.2,.2],x:[0,1,0],wx:1,spear:1,open:0},head:[20*Math.sin(t*.5+i),6,0]}),lod:2,at:P(-13+3.3*i+rnd(i,3),.9,H+.02),yaw:-6+12*rnd(i,4)}));
export const pipe=t=>{const q=k(t,-.6,4.2),z=mix(6,H+3.2,q),y=mix(-34,-15,q);return head()+MERLON+WALL('wall',-46,46,.0,H+.02,20,undefined)+`tower = join([cyl(4.2, 26, segs=48, z0=${H-20}) | move(x, 1.5, 0) for x in (-17,19)]+[_mer | move(0,-4.0,${H+6}) | rot(0,0,30*i) | move(x,1.5,0) for i in range(12) for x in (-17,19)]) | ${STONE()}
bush = join([icosphere(0.35+0.7*rand(i,14), 1) | scale(1.3,1,0.7) | move(q[0],q[1],q[2]) for i, q in zip(range(${BU.length}), [${BU.map(b=>`(${b.map(v=>v.toFixed(2)).join(',')})`).join(',')}])]) | mat("leaf", color="#28361f", color2="#4a5632", shader="noise", scale=3, bump=5, roughness=1) | fur(length=0.22, thick=0.006, density=0.9, lift=0.9, jitter=0.8)
ledge = box(80, 2.3, 3, z0=46.8) | move(0,-.6,0) | ${ROCK()}
ground = terrain(260, 200, 14, res=160, seed=3, octaves=6, ridged=false) | move(0, -60, -14) | mat("alpine", color="#33402b", color2="#3a3c3a", snow=999, roughness=1)
wood = join([icosphere(1.2+1.8*rand(i,24), 1) | scale(1,1,1.1) | move(-60+120*rand(i,21), -75+72*rand(i,22), -2+2*rand(i,23)) for i in range(900)]) | mat("leaf", color="#1f2c1b", color2="#33422a", shader="noise", scale=1.2, bump=4, roughness=1)
`+MOON('(0.55,0.62,-0.55)',4.2)+NIGHT(0,1.05)+cam([mix(-5,2.4,q),y,z],[mix(0,1.2,q),2,mix(30,H+1.3,q)],mix(56,44,q),.004,Math.hypot(y,1))+out(.55)};
