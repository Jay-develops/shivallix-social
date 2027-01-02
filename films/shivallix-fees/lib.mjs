// new props for "What are your fees?" : bubble, fee tag, blocks, eraser, chat phone, endless letter, the world inside the phone
import{fileURLToPath}from'url';import{eye,n,P}from'./set.mjs';const DD=fileURLToPath(new URL('./data/',import.meta.url)).replace(/\\/g,'/');
const put=(s,op)=>s.split('\n').map(l=>/^[a-z]\w* = /.test(l)?l.replace(/ \| mat\((?!.* \| mat\()/,op+' | mat('):l).join('\n'),word=(id,w,x,z,y,m)=>`${id} = load("${DD}w_${w}.obj") | move(${n(x)},${n(y)},${n(z)}) | ${m}\n`,CR='mat("cream", color="#fff3d6", roughness=0.20, clearcoat=0.9)',GO='mat("foil", color="#ffcf6a", metallic=1, roughness=0.16)';
const place=o=>` | scale(${n((o.k??1)/Math.sqrt(o.sq??1))},${n((o.k??1)/Math.sqrt(o.sq??1))},${n((o.k??1)*(o.sq??1))}) | rot(${n(o.pitch??0)},${n(o.roll??0)},${n(o.turn??0)}) | move(${n(o.at[0])},${n(o.at[1])},${n(o.at[2]+(o.dz??0))})`;
export const bubble=o=>put(`ubod = extrude2d(rect2d(3.10,1.62,r=0.40,segs=18) | union2d([(-1.15,-0.70),(-0.45,-0.70),(-1.35,-1.30)] | fillet2d(0.05)),0,0.34) | bevel(all,0.10,segs=8) | rot(90,0,0) | move(0,0.34,1.30) | mat("ubodm", color="#1257c9", roughness=0.16, clearcoat=1, wear=0.15, dirt=0.12, subsurface=0.2, sss_radius=0.05)
urim = tube([${[...Array(4)].flatMap((_,q)=>{const a=1.42,b=.68,c=.30,C=[[a-c,b-c,0],[-a+c,b-c,90],[-a+c,-b+c,180],[a-c,-b+c,270]][q];return[...Array(9)].map((_,i)=>{const t=(C[2]+90*i/8)*Math.PI/180;return P([C[0]+c*Math.cos(t),-.005,1.30+C[1]+c*Math.sin(t)])})}).concat([P([1.42,-.005,1.30+.38])]).join(',')}],0.020,segs=14) | ${GO}
${word('uq1','q1',0,1.40,.02,CR)}${word('uq2','q2',0,.84,.02,CR)}`,place(o));
// the fee tag: a shy price tag that lives
export function tag(o){const{look=[0,0],lid=.15,tilt=0,mood=0,id='g',lo=0,rocket=0,t=0}=o,M='mat("tagm", color="#ff4b2b", roughness=0.22, clearcoat=1, wear=0.15, subsurface=0.15, sss_radius=0.04)';let s=`tb = extrude2d([(-0.62,0),(0.62,0),(0.62,1.05),(0.30,1.42),(-0.30,1.42),(-0.62,1.05)] | fillet2d(0.13,segs=8) | cut2d(circle2d(0.085,at=(0,1.24),segs=32)),0,0.26) | bevel(all,0.07,segs=6) | rot(90,0,0) | move(0,0.13,0.10) | ${M}
tr = torus(0.105,0.028,segs=48,rings=16) | rot(90,0,0) | move(0,-0.145,1.34) | ${GO}
ts = tube(spline([(0,-0.10,1.36),(0.06,-0.02,1.62),(0.28,0.05,1.84),(0.50,0.02,1.72)],8),0.030,segs=14) | mat("rope", color="#f0d9a8", roughness=0.9)
${word('tw',lo?'feeL':'fee',0,.24,-.115,CR)}tf = join([sphere(0.13,segs=32,rings=22) | scale(1,1.3,0.7) | move(q*0.28,-0.06,0.07) for q in (-1,1)]) | mat("tagf", color="#a81f10", roughness=0.25, clearcoat=0.8)
tm = tube([${[...Array(13)].map((_,i)=>{const q=i/6-1;return P([q*.13,-.155,.685-.050*mood*(1-q*q)])}).join(',')}],0.018,segs=12) | mat("moum", color="#3b0808", roughness=0.5)
`+eye('gg',[-.185,-.10,.93],.165,look,lid,-tilt,M,'#2f6b3a')+eye('hh',[.185,-.10,.93],.165,look,lid,tilt,M,'#2f6b3a');if(rocket)s+=`tfl = join([revolve([(0,0),(0.10,-0.10),(0.13,-0.26),(0.06,-0.55),(0,-${n(.75+.15*Math.sin(t*50))})],segs=32) | move(q*0.28,0,0.06) for q in (-1,1)]) | mat("flame", color="#ffb13c", emissive="#ff8a1f", emission=9)\n`;s=put(s,place(o));return id==='g'?s:s.replace(/^(\w+) = /gm,id+'$1 = ')}
// a toy block with two studs and raised words
export function block(o){const{id='a',w=['a1','a2'],c='#0a8a4e'}=o;return put(`${id}b = box(2.10,0.62,0.86) | bevel(all,0.075,segs=6) | move(0,0,0.43) | mat("blk${id}", color="${c}", roughness=0.18, clearcoat=1, wear=0.18, subsurface=0.12, sss_radius=0.04)
${id}s = join([cyl(0.17,0.16,segs=72,z0=0.84) | bevel(top_rim,0.03,segs=4) | move(x,0,0) for x in (-0.66,0,0.66)]) | mat("blk${id}", color="${c}", roughness=0.18, clearcoat=1, wear=0.18)
${word(id+'x',w[0],0,.47,-.285,CR)}${word(id+'y',w[1],0,.15,-.285,CR)}`,place(o))}
export const eraser=o=>put(`eb = box(1.25,0.62,0.66) | bevel(all,0.14,segs=8) | mat("erp", color="#f7859b", roughness=0.75, subsurface=0.4, sss_radius=0.06, dirt=0.25)
es = box(0.80,0.67,0.71) | bevel(all,0.10,segs=6) | move(0.26,0,0) | mat("ers", color="#1550b8", roughness=0.45, clearcoat=0.3, wear=0.3)
eg = join([box(0.05,0.69,0.73) | bevel(all,0.02,segs=3) | move(x,0,0) for x in (-0.05,0.57)]) | ${GO}
`,place(o));
export const chat=o=>put(`fbod = extrude2d(rect2d(1.86,3.56,r=0.24,segs=16),0,0.17) | bevel(all,0.045,segs=6) | rot(90,0,0) | move(0,0.10,1.80) | mat("titan", color="#20242c", metallic=0.7, roughness=0.25, clearcoat=0.6)
frim = tube([${[...Array(4)].flatMap((_,q)=>{const a=.93,b=1.78,c=.24,C=[[a-c,b-c,0],[-a+c,b-c,90],[-a+c,-b+c,180],[a-c,-b+c,270]][q];return[...Array(9)].map((_,i)=>{const t=(C[2]+90*i/8)*Math.PI/180;return P([C[0]+c*Math.cos(t),.015,1.80+C[1]+c*Math.sin(t)])})}).concat([P([.93,.015,3.34])]).join(',')}],0.022,segs=16) | ${GO}
fscr = load("${DD}card.obj") | scale(1.66,1,3.32) | move(0,-0.074,1.80) | mat("fscr", texture="${DD}${o.tex||'chat0'}.png", color="#ffffff", emissive="#ffffff", emission=${n(.50*(o.glow??1))}, roughness=0.25, wear=0)
ffee = join([sphere(0.19,segs=40,rings=28) | scale(1,1.35,0.62) | move(q*0.45,-0.10,0.10) for q in (-1,1)]) | mat("titan2", color="#ffb400", roughness=0.25, clearcoat=0.9)
`,place(o));
// three typing dots that bounce in front of the phone
export const dots=(at,t,k=1)=>[0,1,2].map(i=>`dt${i} = sphere(${n(.15*k)},segs=48,rings=34) | move(${n(at[0]+(i-1)*.42*k)},${n(at[1])},${n(at[2]+.20*k*Math.max(0,Math.sin(t*9-i*.9)))}) | mat("dotm", color="#ffffff", emissive="#9fe8ff", emission=1.2, roughness=0.15, clearcoat=1)\n`).join('');
// the letter: a paper band that leaves the phone, runs over the desk and winds round whoever stands at c; L = how much is out (0..1)
export function letter(L,from,c,t){const K=[];const a=[from[0],from[1],from[2]];for(let i=0;i<=14;i++){const u=i/14;K.push([a[0]+(c[0]-.95-a[0])*u,a[1]-.55*Math.sin(u*Math.PI*.5),a[2]*(1-u)**1.6+.04+.10*Math.sin(u*9+t*3)*(1-u)])}const T=4.1;for(let i=1;i<=150;i++){const u=i/150,g=Math.PI+u*T*2*Math.PI,r=.96-.10*u+.035*Math.sin(u*40);K.push([c[0]+r*Math.cos(g),c[1]+r*.92*Math.sin(g),.04+1.52*u+.03*Math.sin(u*33)])}
 const D=[0];for(let i=1;i<K.length;i++)D.push(D[i-1]+Math.hypot(...K[i].map((v,j)=>v-K[i-1][j])));const E=D.at(-1)*L,pts=[],uv=[],f=[];let m=0;for(let i=0;i<K.length;i++){if(D[i]>E&&i>1)break;const q=K[i],h=.46;pts.push(P(q),P([q[0]+.02,q[1],q[2]+h]));const u=(D[i]-E)/7.5;uv.push(`(${n(u)},0)`,`(${n(u)},1)`);m=i}for(let i=0;i<m;i++){const b=2*i;f.push(`(${b},${b+2},${b+3},${b+1})`)}
 const e=K[m];return`lett = mesh([${pts.join(',')}],[${f.join(',')}],uvs=[${uv.join(',')}]) | mat("letm", texture="${DD}letter.png", color="#ffffff", roughness=0.85, wear=0)\n`+(L<.985?`lrol = cyl(${n(.10+.16*(1-L))},0.46,segs=64) | move(${n(e[0])},${n(e[1]-.05)},${n(e[2]+.23)}) | mat("lrolm", color="#fff3da", roughness=0.85)\n`:'')}
// inside her phone: a dark glossy stage, soft floating lights, glowing glass
export const inside=t=>`floor = cyl(7.5,0.3,segs=160) | bevel(all,0.05,segs=4) | move(0,1,-0.15) | mat("stagef", color="#3a1478", roughness=0.12, clearcoat=1, metallic=0.1)
ring = join([torus(r,0.035,segs=180,rings=14) | move(0,0,0.02) for r in (2.25,2.9)]) | mat("neon1", color="#ff5fb8", emissive="#ff3fa4", emission=5)
back = box(60,0.5,40) | move(0,20,8) | mat("bck", shader=gradient, color="#5a1fb8", color2="#1a0b4a", emissive="#4a1a9e", emission=0.55)
orbs = join([sphere(0.25+0.75*rand(k),segs=36,rings=24) | move(-9+18*rand(k,1),8+8*rand(k,2),0.5+10*rand(k,3)+${n(.25*Math.sin(t*.8))}*sin(3*k)) for k in range(26)]) | mat("orbm", color="#c04bff", emissive="#b040ff", emission=1.5)
orbt = join([sphere(0.2+0.5*rand(k),segs=36,rings=24) | move(-9+18*rand(k,11),7+8*rand(k,12),0.5+10*rand(k,13)+${n(.25*Math.sin(t*.7+2))}*sin(2*k)) for k in range(20)]) | mat("orbn", color="#37e0ff", emissive="#23c8ff", emission=2.2)
orbo = join([sphere(0.12+0.3*rand(k),segs=30,rings=20) | move(-8+16*rand(k,21),6+8*rand(k,22),0.5+9*rand(k,23)) for k in range(18)]) | mat("orbo", color="#ffd06a", emissive="#ffb83a", emission=4)
mot2 = join([icosphere(0.010+0.012*rand(k,3),1) | move(-2.6+5.2*rand(k,8),-1.4+4*rand(k,9),0.3+4.4*rand(k,11)+${n(.12*Math.sin(t))}*sin(k)) for k in range(70)]) | mat("mot2", color="#ffe0ff", emissive="#ffc0ff", emission=4)
light("area", at=(-3.8,-6.0,5.2), look=(0,0,1.5), size=2.8, power=560, color="#ffe2cf")
light("area", at=(4.6,-3.0,3.0), look=(0,0,1.5), size=(1.8,3.2), power=300, color="#4fb9ff")
light("area", at=(-2.8,3.2,4.6), look=(0,0,1.6), size=(1.6,1.2), power=620, color="#ff58c0")
light("area", at=(2.8,3.2,4.6), look=(0,0,1.6), size=(1.6,1.2), power=560, color="#9a6bff")
world(top="#3a1a7a", horizon="#6a2a9a", bottom="#1a0a3a", strength=0.5)\n`;
