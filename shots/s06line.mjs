import{M,mav,NIGHT,MOON,head,cam,out,ROCK,VALLEY,LADDER,k,mix,rnd}from'./env.mjs';
// one rope, one by one: the line of men from the side, the valley below
export const men=t=>[...Array(6)].map((_,i)=>mav(i,{pose:M.climb(.12+.58*t+[0,.37,.81,.15,.62,.4][i],{look:24}),at:[0,1.2-2.1*i,.30],lod:i<3?0:1}));
export const pipe=t=>{const q=k(t,-.5,4.8);return head()+LADDER(0,-.30,-16,9)+`rock = terrain(34, 60, 3.4, res=280, seed=12, octaves=8, ridged=true, scale=6) | rot(-90, 0, 0) | scale(1,-1,1) | move(6, 2.55, -12) | ${ROCK('#625c57',2.4)}
_led = [(-7+13*rand(i,1), -14+22*rand(i,2)) for i in range(110)]
ledges = join([box(0.5+1.6*rand(i,4), 0.5+0.6*rand(i,5), 0.12+0.5*rand(i,6)) | bevel(all, 0.035, segs=2) | rot(14*(rand(i,7)-0.5), 10*(rand(i,8)-0.5), 40*(rand(i,9)-0.5)) | move(q[0], 0.62+0.35*rand(i,10), q[1]) for i, q in zip(range(110), _led)]) | ${ROCK('#625c57',2.4)}
_tu = [(-3+6*rand(i,41), -9+16*rand(i,42)) for i in range(40)]
grass = join([tube([(q[0],0.32,q[1]), (q[0]+0.10*(rand(j,i)-0.5), 0.22-0.05*rand(j,i+50), q[1]+0.10), (q[0]+0.34*(rand(j,i)-0.5), 0.12-0.12*rand(j,i+50), q[1]+0.06-0.10*rand(j,i+90))], [0.0045,0.0035,0.0008], segs=5) for i, q in zip(range(40), _tu) for j in range(16)]) | mat("drygrass", color="#8a7a45", roughness=0.9)
moon = sphere(6, segs=40, rings=24) | move(-190, 60, 74) | mat("moon", color="#e8eefc", emissive="#dfe8ff", emission=5)
`.replace('0.62+0.35*rand(i,10)','0.62+0.35*rand(i,10)')+VALLEY(-150,-90)+MOON('(0.80,0.20,-0.52)',2.4)+`light("area", at=(2.4,-2.6,3.4), look=(0,0,1.2), size=1.4, power=60, color="#8fb0ea")\nlight("area", at=(0.4,-0.6,9.5), look=(0,-0.1,2.0), size=0.6, power=90, color="#ffb070")\n`+NIGHT(.0042,.5)+cam([mix(3.0,2.5,q),mix(-2.5,-2.9,q),mix(.9,3.6,q)],[-.15,-.25,mix(1.0,1.9,q)],52,.005,3.6)+out(.55)};
