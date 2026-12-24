import*as M from'../man/man.mjs';
export const men=t=>[{pose:M.stand({head:[-14,-9,2],turn:8,back:true,sheathed:true}),look:'tanaji',lod:-1,cloth:'#d8c8a6',wrap:'#c9601f',gaze:[-.05,.12]}];
export const pipe=`T0 = 0
smooth(45)
#MEN
wall = box(8,0.4,6,z0=-1) | move(0,3.4,0) | mat("stone", color="#3b3632", color2="#26221f", shader="noise", scale=2, bump=2, roughness=0.95)
light("area", at=(-0.95,-1.05,1.95), look=(0,0,1.6), size=0.32, power=17, color="#ff9b52")
light("area", at=(1.2,0.75,2.25), look=(0,0,1.6), size=0.7, power=26, color="#9db9ee")
light("area", at=(0.9,-1.6,1.2), look=(0,0,1.6), size=1.0, power=1.8, color="#8fa6d0")
light("point", at=(-1.5,2.6,1.6), power=25, color="#ff8a3c", radius=0.08)
world(top="#0a1020", horizon="#1b2740", bottom="#0a0d16", strength=0.35)
camera((0.16,-0.98,1.60), (0.02,-0.02,1.585), fov=34, aperture=0.011, focus=0.90)
render(size=(1080,1350), spp=160, tonemap="agx", exposure=0.4, bloom=0.2, lens=0.4, ground=false)
`;
