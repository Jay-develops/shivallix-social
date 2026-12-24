import{M,P,mav,foe,NIGHT,MOON,head,cam,out,ROCK,WALL,MERLON,VALLEY,k,mix,rnd}from'./env.mjs';
// up the black rock to the wall and its torches
const H=62;export const fires=t=>[...Array(13)].map((_,i)=>({p:P(-21+3.5*i+rnd(i),-.05,H+1.35),seed:i,w:.13,h:.75,s:2.0,pw:1.2}));
export const torchPower=1.1;
export const men=t=>[...Array(9)].map((_,i)=>foe(i,{pose:M.stand({right:{w:[.30,-.2,.2],x:[0,1,0],wx:1,spear:1,open:0},head:[20*Math.sin(t*.5+i),6,0]}),lod:2,at:P(-13+3.3*i+rnd(i,3),.9,H+.02),yaw:-6+12*rnd(i,4)}));
export const pipe=t=>{const q=k(t,-.6,4.2),z=mix(6,H+3.2,q),y=mix(-34,-15,q);return head()+MERLON+WALL('wall',-46,46,.0,H+.02,7,'#6a6054')+`tower = join([cyl(4.2, 13, segs=48, z0=${H-7}) | move(x, 1.5, 0) for x in (-17,19)]+[_mer | move(0,-4.0,${H+6}) | rot(0,0,30*i) | move(x,1.5,0) for i in range(12) for x in (-17,19)]) | mat("stonework", shader="brick", color="#62594e", color2="#2a2622", scale=3.2, bump=1.8, grime=0.8, dirt=0.7)
cliff = terrain(150, 92, 13, res=330, seed=21, octaves=8, ridged=true, scale=17) | rot(90, 0, 0) | move(0, 11.5, ${H-46}) | ${ROCK('#5d5854',1.4)}
_lg = [( -24+48*rand(i,1), ${H-2}-58*rand(i,2)) for i in range(240)]
ledges = join([box(1.2+4.5*rand(i,4), 1.6+1.5*rand(i,5), 0.5+1.7*rand(i,6)) | bevel(all, 0.10, segs=2) | rot(16*(rand(i,7)-0.5), 12*(rand(i,8)-0.5), 40*(rand(i,9)-0.5)) | move(q[0], 0.6+1.4*rand(i,10), q[1]) for i, q in zip(range(240), _lg)]) | ${ROCK('#5d5854',1.4)}
bush = join([icosphere(0.5+0.9*rand(i,14), 1) | scale(1.3,1,0.8) | move(-24+48*rand(i,11), -0.6-0.5*rand(i,13), ${H-4}-56*rand(i,12)) for i in range(90)]) | mat("leaf", color="#28361f", color2="#3d4a2c", shader="noise", scale=2, bump=4, roughness=1)
ground = terrain(260, 200, 14, res=160, seed=3, octaves=6, ridged=false) | move(0, -60, -14) | mat("alpine", color="#33402b", color2="#3a3c3a", snow=999, roughness=1)
wood = join([icosphere(1.2+1.8*rand(i,24), 1) | scale(1,1,1.1) | move(-60+120*rand(i,21), -75+72*rand(i,22), -2+2*rand(i,23)) for i in range(900)]) | mat("leaf", color="#1f2c1b", color2="#33422a", shader="noise", scale=1.2, bump=4, roughness=1)
moon = sphere(7, segs=40, rings=24) | move(70, 260, ${H+80}) | mat("moon", color="#e8eefc", emissive="#dfe8ff", emission=4)
`+MOON('(0.70,0.50,-0.50)',1.7)+NIGHT(.0075,.5)+cam([mix(-5,2.4,q),y,z],[mix(0,1.2,q),2,mix(30,H+1.3,q)],mix(56,44,q),.004,Math.hypot(y,1))+out(.55)};
