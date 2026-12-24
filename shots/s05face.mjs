import{M,NIGHT,head,cam,out,k,mix}from'./env.mjs';
// Tanaji's face: he looks up at the impossible, then decides
export const men=t=>{const u=k(t,.05,.95),d=k(t,1.45,1.95),nod=Math.sin(Math.PI*M.cl((t-2.1)/.55))*5;return[{pose:M.stand({head:[mix(-4,-14,u)+10*d,mix(4,-13,u)+12*d+nod,mix(0,3,u)-2*d],turn:mix(4,10,u),lean:-1+2*d,back:true,sheathed:true,breath:Math.sin(t*2.4),wind:[.04*Math.sin(t*2),.02,-.05]}),look:'tanaji',lod:-1,cloth:'#d8c8a6',wrap:'#b9703a',gaze:[Math.round((-.05*u+.05*d)*20)/20,Math.round((.16*u-.14*d)*25)/25],sweat:.35}]};
export const pipe=t=>{const q=k(t,-.3,3.4);return head()+`rock = terrain(9, 7, 1.6, res=150, seed=12, octaves=7, ridged=true, scale=2) | rot(90,0,0) | move(0.5,3.9,1.8) | mat("rock", color="#4f4a47", color2="#2a2829", shader="noise", scale=4, bump=3, roughness=0.95)
light("area", at=(-0.95,-1.05,2.0), look=(0,0,1.6), size=0.34, power=${(16.5*(1+.10*Math.sin(t*15)+.07*Math.sin(t*27))).toFixed(2)}, color="#ffa05a")
light("area", at=(1.25,0.80,2.3), look=(0,0,1.6), size=0.6, power=34, color="#9db9ee")
light("area", at=(0.9,-1.6,1.2), look=(0,0,1.6), size=1.0, power=2.2, color="#8fa6d0")
light("point", at=(-1.7,2.5,1.4), power=30, color="#ff8a3c", radius=0.08)
light("area", at=(2.2,2.0,4.2), look=(0.5,4,2), size=0.8, power=70, color="#7f9fdc")
`+NIGHT(.01,.4)+cam([mix(.22,.10,q),mix(-1.12,-.86,q),mix(1.545,1.58,q)],[.0,-.02,1.605],33,.010,mix(1.03,.78,q))+out(.5)};
