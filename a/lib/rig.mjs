// The acting: turns a film (lines, gestures, shots, props) into one Bob scene for any run of frames.
import fs from 'fs';import path from 'path';
const ROOT=path.resolve(import.meta.dirname,'..')+'/',PT=JSON.parse(fs.readFileSync(ROOT+'at.json'));export const FPS=24;
const {sin,cos,PI,abs,min,max,exp,sqrt,atan2,asin,hypot,floor}=Math,f=v=>{const s=(+v).toFixed(4);return s==='-0.0000'?'0':s.replace(/\.?0+$/,'')||'0'},pt=a=>'('+a.map(f).join(',')+')';
export const cl=(x,a=0,b=1)=>min(b,max(a,x)),ss=x=>{x=cl(x);return x*x*(3-2*x)},mix=(a,b,u)=>Array.isArray(a)?a.map((v,i)=>v+(b[i]-v)*u):a+(b-a)*u;
export const pop=(t,a,d=.42)=>{if(t<a)return .001;const x=(t-a)/d;return x>=2.4?1:max(.001,1-exp(-5.2*x)*cos(8.6*x))},gone=(t,b)=>b==null?1:1-ss((t-b)/.18);
const sub=(a,b)=>a.map((v,i)=>v-b[i]),add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),nrm=a=>{const l=hypot(...a)||1;return a.map(v=>v/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],D=180/PI;
const cat=(K,n=6)=>{const o=[];for(let i=0;i<K.length-1;i++)for(let j=0;j<n;j++){const u=j/n,a=K[max(0,i-1)],b=K[i],c=K[i+1],d=K[min(K.length-1,i+2)];o.push(b.map((_,k)=>.5*(2*b[k]+(c[k]-a[k])*u+(2*a[k]-5*b[k]+4*c[k]-d[k])*u*u+(3*b[k]-a[k]-3*c[k]+d[k])*u**3)))}o.push(K.at(-1));return o};
export const ct=(K,s=16,n=6)=>{const c=cat(K,n);return`tube([${c.map(p=>pt(p.slice(0,3))).join(',')}],[${c.map(p=>f(max(.0004,p[3]))).join(',')}],segs=${s})`};
// turn whose z axis is `z` and whose palm (-y) looks along `p`, as Bob's rot(rx,ry,rz)
const euler=(z,p)=>{z=nrm(z);let y=mul(nrm(sub(p,mul(z,dot(p,z)))),-1);const x=cross(y,z);return[atan2(y[2],z[2])*D,-asin(cl(x[2],-1,1))*D,atan2(x[1],x[0])*D]};
export const HY=.20,HZ=.485;
export const PAL={pink:{wall:'#ffd3cc',arch:'#fff1e4',top:'#a9e3cb',kurta:'#c3a5f2',apron:'#fff4e4',pocket:'#ffd9c9',acc:'#ff8f7d'},
 mint:{wall:'#bfe8d8',arch:'#f3fff6',top:'#ffd0a8',kurta:'#f7a8b4',apron:'#fff6ea',pocket:'#ffe3b8',acc:'#ff9a76'},
 lilac:{wall:'#d9ccff',arch:'#f8f2ff',top:'#ffe0a3',kurta:'#8fd6c4',apron:'#fff6ea',pocket:'#ffd0d0',acc:'#a487ee'},
 butter:{wall:'#ffe6a8',arch:'#fff8e2',top:'#b9d3ff',kurta:'#ff9f93',apron:'#fff6ea',pocket:'#cfe6ff',acc:'#ff8a70'},
 sky:{wall:'#c2dcff',arch:'#f2f8ff',top:'#ffc7c0',kurta:'#ffd27a',apron:'#fffaf0',pocket:'#d9ccff',acc:'#6f9cf0'},
 peach:{wall:'#ffd9b8',arch:'#fff5e8',top:'#cdbcff',kurta:'#8cc8e8',apron:'#fff6ea',pocket:'#ffd0d0',acc:'#ff8d6b'}};
// ---- arm poses. w = wrist, d = fingers point, p = palm looks, e = elbow side; written for her left arm (+x), mirrored for the other
const ARM={rest:{w:[.118,HY-.178,.050],d:[-.45,-1,-.12],p:[0,-.1,-1],h:'rest',e:[1,.1,-.2]},low:{w:[.150,HY-.120,.045],d:[-.2,-1,-.1],p:[0,-.1,-1],h:'rest',e:[1,.4,0]},
 point:{w:[.185,HY-.135,.200],d:[-.06,-.12,1],p:[-.1,-1,-.1],h:'point',e:[.8,.2,-1]},open:{w:[.215,HY-.135,.185],d:[.62,-.42,.66],p:[-.25,-.75,.62],h:'open',e:[.8,.3,-1]},
 chin:{w:[.070,HY-.128,.268],d:[-.30,.10,1],p:[-.4,.9,.1],h:'point',e:[.7,-.4,-1]},heart:{w:[.050,HY-.128,.170],d:[-1,-.25,.25],p:[-.1,1,0],h:'rest',e:[1,-.1,-.6]},
 show:{w:[.225,HY-.165,.120],d:[.75,-.62,.18],p:[.1,-.25,1],h:'open',e:[.8,.4,-1]},thumb:{w:[.150,HY-.170,.180],d:[-1,-.25,.05],p:[.1,.9,.1],h:'thumb',e:[1,.1,-.8]},
 up:{w:[.205,HY-.060,.385],d:[.12,-.12,1],p:[-.1,-1,0],h:'open',e:[1,.1,-.6]},fist:{w:[.165,HY-.150,.210],d:[-.15,-.15,1],p:[-.2,-1,0],h:'fist',e:[.8,.2,-1]},
 phone:{w:[.085,HY-.165,.175],d:[-.35,-.15,1],p:[-.5,.9,.1],h:'rest',e:[.9,.1,-1]},palm:{w:[.120,HY-.190,.165],d:[-.25,-.35,1],p:[0,-1,.1],h:'open',e:[.9,.2,-1]}};
const flip=a=>[-a[0],a[1],a[2]];
function arm(side,p0,p1,u){const a=ARM[p0],b=ARM[p1],k=ss(u),lift=.022*sin(PI*k)*(p0===p1?0:1),P={w:mix(a.w,b.w,k),d:nrm(mix(a.d,b.d,k)),p:nrm(mix(a.p,b.p,k)),e:nrm(mix(a.e,b.e,k)),h:k<.5?a.h:b.h};P.w=add(P.w,[0,-lift,lift]);
 const S=[.100,HY+.004,.262],L=.128;let v=sub(P.w,S),n=hypot(...v),w=P.w;if(n>2*L*.985){w=add(S,mul(v,2*L*.985/n));v=sub(w,S);n=hypot(...v)}const h=sqrt(max(0,L*L-n*n/4)),dir=nrm(v);let e=sub(P.e,mul(dir,dot(P.e,dir)));e=nrm(e);const E=add(add(S,mul(v,.5)),mul(e,h)),fl=side>0?x=>x:flip;
 const M=(a,b,u)=>mix(a,b,u),C=[[...S,.040],[...M(S,E,.55),.0405],[...add(E,mul(e,-.010)),.0370],[...M(E,w,.5),.0345],[...w,.0305]].map(q=>[...fl(q.slice(0,3)),q[3]]),fd=nrm(sub(w,E)),eh=euler(fl(P.d),fl(P.p)),ec=euler(fl(nrm(add(fd,mul(P.d,.35)))),fl(P.p));
 return{tube:`${ct(C,36,5)} + sphere(0.0400,segs=44,rings=28,at=${pt(fl(S))}) + sphere(0.0305,segs=36,rings=24,at=${pt(fl(w))})`,h:P.h,w:fl(add(w,mul(P.d,.012))),eh,cu:fl(add(w,mul(fd,.006))),ec,br:fl(add(w,mul(P.d,.020)))}}
// ---- the film
export function film(P){const dir=ROOT+'films/'+P+'/',F=JSON.parse(fs.readFileSync(dir+'film.json')),C=JSON.parse(fs.readFileSync(dir+'audio/cues.json')),Q=Object.fromEntries(C.cues.map(c=>[c.id,c]));
 const W=(id,w,k=0)=>{const c=Q[id];if(!w)return c.s;const m=c.words.filter(x=>x.t.toLowerCase().startsWith(w.toLowerCase()))[k];if(!m)throw Error(`${P}: ${id} has no word ${w}`);return m.s},T=v=>typeof v==='number'?v:Array.isArray(v)?W(v[0],typeof v[1]==='string'?v[1]:null)+(v.find((q,i)=>i>0&&typeof q==='number')||0):W(v);
 return{F,C,Q,W,T,D:C.dur,mouth:C.mouth,dir}}
const track=(K,t,d)=>{let i=-1;for(let j=0;j<K.length&&K[j][0]<=t;j++)i=j;const b=i<0?d:K[i][1],a=i<1?d:K[i-1][1],u=i<0?1:(t-K[i][0])/(K[i][2]||.34);return[a,b,cl(u)]};
export function scene(P,frames,opt={}){const X=film(P),{F,C,T,D:DUR}=X,pal=PAL[F.pal],spp=opt.spp||16,size=opt.size||[720,1280];
 const L=[];const A=(n,fn)=>{const v=frames.map(i=>fn(i/FPS,i)),s=v.map(q=>Array.isArray(q)?pt(q):typeof q==='number'?f(q):q);if(s.every(q=>q===s[0]))L.push(`${n} = ${s[0]}`);else L.push(`${n} = [${s.join(',')}][frame]`)};
 const ges=(who,k)=>(F.act||[]).filter(a=>a.who===who&&a[k]!==undefined).map(a=>[T(a.at),a[k],a.d]).sort((a,b)=>a[0]-b[0]);
 const spk=(who,t)=>{const c=C.cues.find(c=>c.who===who&&t>=c.s-.03&&t<=c.e+.05);if(!c)return 0;const m=C.mouth[min(C.mouth.length-1,max(0,Math.round(t*30)))]||0;return cl(m*1.08)};
 const active=t=>{let w=C.cues[0].who;for(const c of C.cues)if(c.s-.12<=t)w=c.who;return w};
 const smooth=(fn,t,w=.10)=>(fn(t-w)+fn(t-w/2)+fn(t)+fn(t+w/2)+fn(t+w))/5,bl=(t,s,p)=>{const q=((t+s)%p+p)%p;return q<.14?1-abs(q-.07)/.07:0};
 const S0=t=>{let k='';for(const q of F.shots.map(q=>[T(q.at),q.cam]).sort((a,b)=>a[0]-b[0]))if(q[0]<=t+1e-6||!k)k=q[1];return k};
 // Meera
 const LK=ges('M','look'),HD=ges('M','head'),MB=ges('M','brow'),ML=ges('M','L'),MR=ges('M','R'),MM=ges('M','mood');
 const look=(K,t,d)=>{const[a,b,u]=track(K,t,d);return mix(a,b,ss(u))};
 A('HR',t=>{const tk=smooth(x=>spk('M',x),t),ac=smooth(x=>active(x)==='M'?0:1,t,.22),h=look(HD,t,[0,0,0]);const auto=look(LK,t,ac);return[-1.5+3.2*tk*sin(t*7.1)+1.1*sin(t*1.7)+h[0],3+2.0*sin(t*1.13+1)+h[1],14*auto+1.6*sin(t*.9)+3*tk*sin(t*3.3)+h[2]]});
 A('SW',t=>[.0035*sin(t*1.05),0,.0016*sin(t*2.3)]);A('MB',t=>{const u=look(MB,t,0);return max(0,min(1.5,u+.35*smooth(x=>spk('M',x),t,.16)))});
 A('EB',t=>max(.10,1-.92*bl(t,1.3,3.7)-.92*bl(t,.2,5.9)));A('MO',t=>spk('M',t+.02));A('MW',t=>.86+.22*sin(t*23)*spk('M',t));A('EL',t=>{const ac=smooth(x=>active(x)==='M'?0:1,t,.12);return[.0030*look(LK,t,ac),0,-.0012*look(LK,t,ac)]});
 const sad=t=>look(MM,t,0);A('SM',t=>sad(t));
 const arms={};for(const[s,K,n]of[[1,ML,'L'],[-1,MR,'R']]){const v=frames.map(i=>{const[a,b,u]=track(K,i/FPS,'rest');return arm(s,a,b,u)});arms[n]=v;const st=v.every(q=>q.tube===v[0].tube);L.push(st?`AT${n} = ${v[0].tube}`:v.map((q,i)=>`_t${n}${i} = ${q.tube}`).join('\n')+`\nAT${n} = [${v.map((_,i)=>`_t${n}${i}`).join(',')}][frame]`);A('HW'+n,(t,i)=>v[frames.indexOf(i)].w);A('HE'+n,(t,i)=>v[frames.indexOf(i)].eh);A('CW'+n,(t,i)=>v[frames.indexOf(i)].cu);A('CE'+n,(t,i)=>v[frames.indexOf(i)].ec);A('BW'+n,(t,i)=>v[frames.indexOf(i)].br);const hs=[...new Set(v.map(q=>q.h))];hs.forEach(h=>L.push(`_h${n}_${h} = load("${opt.root||'../../'}mesh/hand_${h}.ply")`));L.push(hs.length===1?`HM${n} = _h${n}_${hs[0]}`:`HM${n} = [${v.map(q=>`_h${n}_${q.h}`).join(',')}][frame]`)}
 // Tagu
 const hop=(t,a)=>a;const TP=ges('T','to'),TH=ges('T','hop'),TA=ges('T','arms'),TL=ges('T','look'),TT_=ges('T','tilt');const t0=F.tagu||[.205,-.150,0];
 const jump=t=>{let z=0,q=1;for(const h of TH){const u=(t-h[0])/.42;if(u>-.25&&u<0)q=1-.13*sin(PI*(u+.25)/.25);if(u>=0&&u<=1){z=max(z,.060*(h[1]||1)*4*u*(1-u));q=1+.07*sin(PI*u)}if(u>1&&u<1.5)q=1-.12*sin(PI*(u-1)/.5)}return[z,q]};
 A('TP',t=>{const bs=S0(t)==='board',[a,b,u]=track(TP,t,t0),p=bs?[.655,-.175,0]:mix(a,b,ss(u)),mv=a!==b?abs(sin(u*PI*3))*.020*(u<1?1:0):0,tk=smooth(x=>spk('T',x),t);return[p[0],p[1],p[2]+jump(t)[0]+mv+.0035*tk*abs(sin(t*9))]});
 A('TQ',t=>jump(t)[1]*(1+.012*sin(t*2.6)));A('TR',t=>{const tk=smooth(x=>spk('T',x),t),l=S0(t)==='board'?0:look(TL,t,active(t)==='T'?.35:1);return[1.5*sin(t*1.4),4*sin(t*1.9)+5*tk*sin(t*6.1)+look(TT_,t,0),-24*l]});
 A('TB',t=>max(.10,1-.92*bl(t,2.1,4.3)));A('TM',t=>spk('T',t+.02));
 const TAR={rest:[-28,-20],up:[62,62],one:[-20,68],wave:[-20,60],show:[10,10],hip:[-52,-52],think:[-30,40]};
 A('TAL',t=>{const[a,b,u]=track(TA,t,'rest');return mix(TAR[a][0],TAR[b][0],ss(u))+(b==='wave'?0:3*sin(t*3))+16*smooth(x=>spk('T',x),t)*sin(t*5.3)});A('TAR',t=>{const[a,b,u]=track(TA,t,'rest');return mix(TAR[a][1],TAR[b][1],ss(u))+(b==='wave'?26*sin(t*13):3*sin(t*3+1))+16*smooth(x=>spk('T',x),t)*sin(t*5.3+1.4)});
 // camera
 const S=F.shots.map(s=>({...s,a:T(s.at)})).sort((a,b)=>a.a-b.a);S[0].a=0;const CAMS={board:[[.585,-1.62,.30],[.585,0,.245],27.5],lap:[[.045,-2.10,.53],[.030,0,.335],28.5],tagu2:[[-.02,-1.25,.215],[.190,-.13,.135],23.5],phone:[[.050,-1.30,.23],[.045,-.10,.150],24],wide:[[.03,-2.55,.52],[.012,0,.330],28],two:[[.05,-2.22,.53],[.035,0,.372],27.5],meera:[[-.06,-1.74,.55],[-.012,.1,.452],24.5],meeraS:[[-.40,-1.64,.53],[.0,.1,.452],24.5],tagu:[[-.02,-1.22,.215],[.195,-.10,.135],23.5],taguL:[[.10,-1.35,.24],[.150,-.12,.135],25],table:[[.0,-1.45,.34],[.0,-.12,.120],29],tableL:[[-.18,-1.35,.30],[-.05,-.14,.110],27],top:[[.0,-1.15,.85],[.0,-.13,.05],30],face:[[-.03,-1.30,.51],[-.005,.1,.470],20]};
 const cam=t=>{const i=S.findLastIndex(s=>t>=s.a-1e-6),s=S[max(0,i)],e=S[i+1]?.a??DUR,u=cl((t-s.a)/(e-s.a)),k=CAMS[s.cam],z=s.push??.06,o=s.off||[0,0,0],tg=add(k[1],o),ps=add(tg,mul(sub(k[0],k[1]),(s.dist||1)*1));return{ps,tg,fov:k[2]}};
 A('CP',t=>cam(t).ps);A('CT',t=>cam(t).tg);A('CF',t=>cam(t).fov);A('FO',t=>{const c=cam(t);return hypot(...sub(c.ps,c.tg))*.985});
 const hidden=t=>({board:'tagu'})[S[max(0,S.findLastIndex(s=>t>=s.a-1e-6))].cam];const solo=hidden(frames[0]/FPS);
 // props
 const props=(F.props||[]).map((p,i)=>{const a=p.in==null?-9:T(p.in),b=p.out==null?null:T(p.out);if(frames.every(k=>k/FPS<a-.01)||b!=null&&frames.every(k=>k/FPS>b+.2))return'';A('PS'+i,t=>max(.001,pop(t,a)*gone(t,b)));const to=p.move?[T(p.move[0]),p.move[1],p.move[2]||.5]:null;A('PP'+i,t=>to?mix(p.p,to[1],ss((t-to[0])/to[2])):p.p);A('PR'+i,t=>(p.r||0)+(p.spin?p.spin*max(0,t-a):0)+(p.wob?p.wob*sin(t*2.4+i):0));return PROPS[p.k](i,p,{A,T,frames,pal,opt})}).join('\n');
 const HAIR='mat("hairm", color="#3b242c", roughness=0.40)',SKIN='mat("skin", color="#d98a5f", roughness=0.55)',CREAM=`mat("cream", color="${pal.apron}", roughness=0.8)`,EYE='mat("eye", color="#2a1b22", roughness=0.12, clearcoat=1)',e=PT.eye,root=opt.root||'../../';
 const meera=solo?'':`
def hd(m) = m | move(0, -0.010, 0.105) | rot(HR[0], HR[1], HR[2]) | move(SW[0], ${HY+.010}, ${HZ-.105}+SW[2])
head = load("${root}mesh/head.ply") | hd() | ${SKIN}
ears = join([(sphere(0.026, segs=44, rings=28) | scale(0.42, 0.74, 1.0)) - (sphere(0.017, segs=36, rings=22) | scale(0.5, 0.74, 1.0) | move(s*0.0105, -0.005, 0.002)) | rot(0, s*9, 0) | rot(0, 0, -s*16) | move(s*0.1295, 0.004, -0.016) for s in (-1, 1)]) | hd() | ${SKIN}
hair = load("${root}mesh/hair.ply") | hd() | ${HAIR}
bun = load("${root}mesh/bun.ply") | hd() | ${HAIR}
scr = torus(0.040, 0.0088, segs=80, rings=20) | rot(-30, 0, 0) | move(0, 0.0655, 0.1130) | hd() | mat("scr", color="${pal.acc}", roughness=0.7)
curls = join([${[-1,1].map(q=>ct([[q*.098,-.076,.062,.0020],[q*.112,-.074,.036,.0042],[q*.1215,-.066,.006,.0044],[q*.1225,-.064,-.024,.0036],[q*.116,-.069,-.048,.0022],[q*.1105,-.076,-.060,.0006]],12)).join(', ')}]) | hd() | ${HAIR}
eyes = join([sphere(0.0162, segs=48, rings=32) | scale(0.80, 0.36, 1.18*EB) | rot(0, 0, s*17) | move(s*0.045+EL[0], ${f(e-.0005)}, 0.002+EL[2]-0.006*(1-EB)) for s in (-1, 1)]) | hd() | ${EYE}
lids = join([${[-1,1].map(q=>ct([[q*.0305,e-.0040,.0130,.0010],[q*.0370,e-.0056,.0200,.0022],[q*.0450,e-.0044,.0228,.0026],[q*.0537,e-.0002,.0194,.0024],[q*.0608,e+.0046,.0140,.0015],[q*.0660,e+.0080,.0146,.0005]],10)).join(', ')}]) | move(0, -0.0012*(1-EB), -0.0195*(1-EB)) | hd() | mat("lash", color="#2a1b22", roughness=0.5)
glint = join([sphere(0.0043, segs=18, rings=12, at=[(s*0.045+0.0046+EL[0], ${f(e-.0066)}, 0.0100+EL[2]) for s in (-1, 1)]), sphere(0.0019, segs=14, rings=10, at=[(s*0.045-0.0040+EL[0], ${f(e-.0064)}, -0.0055+EL[2]) for s in (-1, 1)])]) | move(0, 0.03*(1 if EB < 0.7 else 0), 0) | hd() | mat("glint", color="#ffffff", emissive="#ffffff", emission=0.9)
brows = join([${[-1,1].map((q,i)=>`${ct([[q*.026,PT.brow[0]-.0006,.0425,.0015],[q*.036,PT.brow[1]-.0008,.0472,.0030],[q*.048,PT.brow[2]-.0008,.0488,.0029],[q*.059,PT.brow[3]-.0006,.0455,.0021],[q*.068,PT.brow[4]-.0002,.0395,.0007]],12)} | rot(0, ${q}*13*SM, 0, origin=(${q*.047}, 0, 0.046))`).join(', ')}]) | move(0, 0.0030*MB, 0.0085*MB) | hd() | ${HAIR}
smile = ${`tube([(0.023*u, ${f(PT.mouth[2])}+0.0025*u*u-0.0006, -0.0535-0.0088*(1-u*u)*(1-1.7*SM)-0.006*SM) for u in [-1+0.125*i for i in range(17)]], [0.0012]+[0.0026 for i in range(15)]+[0.0012], segs=12)`} | scale(1 if MO < 0.13 else 0.001) | move(0, 0 if MO < 0.13 else 0.05, 0) | hd() | mat("mouth", color="#b04f4b", roughness=0.45)
_mo = max(0.13, MO)
def mth(m) = m | move(0, ${f(PT.mouth[2]+.0012)} if MO >= 0.13 else 0.05, -0.0600) | hd()
mouthin = sphere(0.0170, segs=56, rings=36) | scale(MW*(1.0-0.12*_mo), 0.24, 0.16+0.80*_mo) | mth() | mat("mouthin", color="#7c2c33", roughness=0.5)
lipl = torus(0.0168, 0.0017, segs=56, rings=10) | rot(90, 0, 0) | scale(MW*(1.0-0.12*_mo), 0.8, 0.16+0.80*_mo) | move(0, -0.0024, 0) | mth() | mat("mouth", color="#c2605a", roughness=0.45)
teeth = sphere(0.0110, segs=36, rings=20) | scale(MW, 0.22, 0.26+0.10*_mo) | move(0, -0.0024, 0.0100*_mo) | mth() | mat("teeth", color="#fffaf2", roughness=0.3)
tongue = sphere(0.0095, segs=36, rings=20) | scale(1.05, 0.26, 0.55*_mo) | move(0, -0.0024, -0.0085*_mo) | mth() | mat("tongue", color="#ef8f8a", roughness=0.5)
cheeks = join([sphere(0.017, segs=44, rings=22) | scale(1.15, 0.12, 0.80) | rot(0, 0, s*33) | rot(9, 0, 0) | move(s*0.0735, ${f(PT.cheek+.0004)}, -0.037) for s in (-1, 1)]) | hd() | mat("cheek", color="#f0917d", roughness=0.85)
bindi = sphere(0.0036, segs=20, rings=12) | scale(1, 0.4, 1) | move(0, ${f(PT.bindi)}, 0.036) | hd() | mat("bindi", color="#d94f49", roughness=0.4)
jhumka = join([revolve([(0, 0), (0.0095, 0), (0.0100, 0.0012), (0.0078, 0.0080), (0.0030, 0.0118), (0, 0.0122)], segs=36) | move(s*0.134, -0.004, -0.066) for s in (-1, 1)] + [sphere(0.0036, segs=16, rings=10, at=[(s*0.134, -0.006, -0.046) for s in (-1, 1)]), cyl(0.0008, 0.012, segs=10, at=[(s*0.134, -0.005, -0.051) for s in (-1, 1)]), sphere(0.0019, segs=10, rings=8, at=[(s*0.134+0.0088*cos(radians(a)), -0.004+0.0088*sin(radians(a)), -0.0675) for s in (-1, 1) for a in range(0, 360, 40)])]) | hd() | mat("gold", color="#f3c56b", roughness=0.18)
def bd(m) = m | move(SW[0]*0.6, 0, SW[2]*0.5)
torso = revolve([(0, -0.22), (0.128, -0.22), (0.124, -0.06), (0.118, 0.05), (0.118, 0.13), (0.1155, 0.190), (0.106, 0.232), (0.088, 0.261), (0.064, 0.280), (0.046, 0.287), (0, 0.288)], segs=120) | scale(1.05, 0.72, 1) | move(0, ${HY}, 0.040) | bd() | mat("kurta", color="${pal.kurta}", roughness=0.85)
arms = join([ATL, ATR]) | bd() | mat("kurta", color="${pal.kurta}", roughness=0.85)
collar = join([torus(0.0500, 0.0085, segs=88, rings=20) | scale(1.08, 0.84, 1.15) | rot(5, 0, 0) | move(0, ${HY+.002}, 0.327), ${ct([[0,HY-.0440,.320,.0040],[0,HY-.0640,.296,.0040],[0,HY-.0785,.262,.0040],[0,HY-.0850,.222,.0038],[0,HY-.0868,.192,.0030]],12)}]) | bd() | ${CREAM}
cuffs = join([torus(0.0265, 0.0085, segs=56, rings=20) | rot(CEL[0], CEL[1], CEL[2]) | move(CWL[0], CWL[1], CWL[2]), torus(0.0265, 0.0085, segs=56, rings=20) | rot(CER[0], CER[1], CER[2]) | move(CWR[0], CWR[1], CWR[2])]) | bd() | ${CREAM}
bangle = torus(0.0200, 0.0021, segs=52, rings=12) | rot(HEL[0], HEL[1], HEL[2]) | move(BWL[0], BWL[1], BWL[2]) | bd() | mat("gold", color="#f3c56b", roughness=0.18)
apron = (revolve([(0.1335, -0.22), (0.1295, -0.06), (0.1235, 0.05), (0.1235, 0.125), (0.1175, 0.125), (0.1175, 0.05), (0.1235, -0.06), (0.1275, -0.22), (0.1335, -0.22)], segs=150) | scale(1.05, 0.745, 1) | move(0, ${HY}, 0.040) | intersect(box(0.168, 0.4, 0.6) | bevel(vertical, 0.002) | move(0, 0, 0))) | bd() | ${CREAM}
straps = join([${[-1,1].map(q=>ct([[q*.072,HY-.0815,.158,.0066],[q*.071,HY-.0815,.205,.0066],[q*.069,HY-.0755,.250,.0066],[q*.064,HY-.058,.288,.0066],[q*.058,HY-.028,.316,.0066]],14)).join(', ')}]) | bd() | ${CREAM}
pocket = box(0.066, 0.004, 0.044) | bevel(all, 0.0018, segs=3) | move(0, ${f(HY-.0985)}, 0.080) | bd() | mat("pocket", color="${pal.pocket}", roughness=0.85)
handl = HML | rot(HEL[0], HEL[1], HEL[2]) | move(HWL[0], HWL[1], HWL[2]) | bd() | ${SKIN}
handr = HMR | scale(-1, 1, 1) | rot(HER[0], HER[1], HER[2]) | move(HWR[0], HWR[1], HWR[2]) | bd() | ${SKIN}
`;
 const TAG='mat("tagp", color="#ffa06c", roughness=0.55)';
 const tagu=0?'':`
def tg(m) = m | scale(1.10, 1.10, 1.10*TQ) | move(0, 0, 0.092*TQ) | rot(TR[0], TR[1], TR[2], origin=(0, 0, 0.01)) | move(TP[0], TP[1], TP[2])
tagb = load("${root}mesh/tagb.ply") | tg() | ${TAG}
tring = torus(0.0118, 0.0034, segs=48, rings=16) | rot(90, 0, 0) | move(0, -0.0185, 0.043) | tg() | mat("tring", color="#fff6ea", roughness=0.5)
tstr = ${ct([[0,-.010,.046,.0030],[.002,-.010,.070,.0030],[.016,-.006,.096,.0030],[.040,0,.104,.0030],[.058,.002,.088,.0030],[.052,.002,.070,.0026]],12)} | tg() | mat("tstr", color="${pal.acc}", roughness=0.7)
teyes = join([sphere(0.0100, segs=32, rings=22) | scale(0.85, 0.5, 1.22*TB) | move(s*0.0215, -0.0195, -0.006-0.004*(1-TB)) for s in (-1, 1)]) | tg() | ${EYE}
tgl = sphere(0.0027, segs=14, rings=10, at=[(s*0.0215+0.0032, -0.0246+(0.02 if TB < 0.7 else 0), -0.001) for s in (-1, 1)]) | tg() | mat("glint", color="#ffffff", emissive="#ffffff", emission=0.9)
tsm = tube([(0.0100*sin(radians(a)), -0.0195, -0.0225-0.0058*cos(radians(a))) for a in range(-75, 76, 15)], 0.0018, segs=10) | move(0, 0 if TM < 0.13 else 0.02, 0) | tg() | mat("mouth", color="#a34845", roughness=0.5)
tmo = join([sphere(0.0092, segs=36, rings=22) | scale(1.0, 0.22, 0.20+0.85*max(0.13, TM))]) | move(0, -0.0188 if TM >= 0.13 else 0.01, -0.0265) | tg() | mat("mouthin", color="#7c2c33", roughness=0.5)
tto = sphere(0.0056, segs=28, rings=16) | scale(1.0, 0.24, 0.6*max(0.13, TM)) | move(0, -0.0200 if TM >= 0.13 else 0.01, -0.0265-0.0052*TM) | tg() | mat("tongue", color="#ef8f8a", roughness=0.5)
tch = join([sphere(0.0088, segs=28, rings=16) | scale(1.2, 0.2, 0.8) | move(s*0.0385, -0.0180, -0.0225) for s in (-1, 1)]) | tg() | mat("cheek", color="#f58f7c", roughness=0.8)
def ta(s, g) = join([${ct([[0,0,0,.0066],[.012,-.003,-.002,.0062],[.026,-.006,.001,.0062]],14)}, sphere(0.0088, segs=22, rings=14, at=(0.029, -0.0065, 0.0018))]) | rot(0, -g, 0) | scale(s, 1, 1) | move(s*0.054, 0, -0.016)
tarm = join([ta(-1, TAL), ta(1, TAR)]) | tg() | ${TAG}
tleg = join([sphere(0.0128, segs=28, rings=18) | scale(1.05, 1.2, 0.8) | move(s*0.024, -0.004, -0.0715) for s in (-1, 1)]) | tg() | mat("tagl", color="#ee8f5c", roughness=0.55)
`;
 const set=`smooth(50)
wall = box(7, 0.1, 6, z0=-1.2) | move(0, 1.05, 0) | mat("wall", color="${pal.wall}", roughness=0.95)
arch = join([box(0.96, 0.06, 0.52, z0=-0.02), cyl(0.48, 0.06, axis=y, segs=140) | move(0, 0, 0.50)]) | move(0, 1.0, 0) | mat("arch", color="${pal.arch}", roughness=0.95)
counter = box(4.2, 0.74, 0.9, z0=-0.9) | bevel(all, 0.035, segs=8) | move(0, -0.04, 0) | mat("counter", color="${pal.top}", roughness=0.6)
light("area", at=(-1.5, -1.7, 1.9), look=(0, 0.15, 0.25), size=1.1, power=125, color="#fff3e6")
light("area", at=(1.7, -0.9, 1.0), look=(0, 0.15, 0.25), size=1.2, power=18, color="#e6dcff")
light("area", at=(0.5, 0.95, 1.9), look=(0, 0.2, 0.45), size=0.8, power=30, color="#ffe9dc")
world(color="${pal.arch}", strength=0.60)
camera((CP[0], CP[1], CP[2]), (CT[0], CT[1], CT[2]), fov=CF, aperture=0)
photo(size=(${size}), spp=${spp}, ground=false, tonemap=filmic, exposure=0.20, lens=0, bounces=3, frames=${frames.length}, fps=${FPS})
`;
 return L.join('\n')+'\n'+set+meera+tagu+props}
// ---- props: every one gets PSi (size), PPi (place), PRi (turn)
const at=i=>`scale(PS${i}) | rot(0, 0, PR${i}) | move(PP${i}[0], PP${i}[1], PP${i}[2])`,ma=(n,c,r=.55,x='')=>`mat("${n}", color="${c}", roughness=${r}${x})`;
const seqtex=(i,p,{opt,A,T})=>{const q=p.seq.map(([a,n])=>[T(a),n]);A('SX'+i,t=>{let n=q[0][1];for(const[a,m]of q)if(t>=a)n=m;return`"${opt.root||'../../'}tex/${n}.png"`})};
export const PROPS={
 laptop3:(i,p,x)=>{seqtex(i,p,x);return`lb${i} = box(0.270, 0.170, 0.010, z0=0) | bevel(vertical, 0.014, segs=6) | bevel(top_rim, 0.002, segs=3) | move(0, 0.10, 0) | ${at(i)} | ${ma('lap','#a9bff5',.4)}\nll${i} = box(0.290, 0.009, 0.196, z0=0) | bevel(all, 0.004, segs=4) | rot(-10, 0, 0) | move(0, 0, 0.004) | ${at(i)} | ${ma('lap','#a9bff5',.4)}\nls${i} = load("${x.opt.root||'../../'}tex/card.obj") | scale(0.272, 1, 0.174) | move(0, -0.0055, 0.099) | rot(-10, 0, 0) | move(0, 0, 0.004) | ${at(i)} | mat("ls${i}", texture=SX${i}, color="#ffffff", roughness=0.4, emissive="#ffffff", emission=0.15, wear=0)`},
 phone3:(i,p,x)=>{seqtex(i,p,x);return`ph${i} = box(0.118, 0.012, 0.236) | bevel(all, 0.005, segs=4) | move(0, 0.0065, 0.118) | rot(-6, 0, 0) | ${at(i)} | ${ma('phb','#a487ee',.35)}\npf${i} = load("${x.opt.root||'../../'}tex/card.obj") | scale(0.106, 1, 0.222) | move(0, -0.0008, 0.118) | rot(-6, 0, 0) | ${at(i)} | mat("pf${i}", texture=SX${i}, color="#ffffff", roughness=0.35, emissive="#ffffff", emission=0.15, wear=0)`},
 // a card with a drawn picture, standing on the counter or hanging: w, h, tex
 card:(i,p,{opt})=>`cb${i} = box(${p.w}, 0.012, ${p.h}) | bevel(horizontal, 0.0) | bevel(all, 0.0045, segs=4) | move(0, 0.0065, ${p.h/2}) | ${at(i)} | ${ma('cardb','#fffaf2',.6)}\ncf${i} = load("${opt.root||'../../'}tex/card.obj") | scale(${p.w-.012}, 1, ${p.h-.012}) | move(0, -0.0008, ${p.h/2}) | ${at(i)} | mat("cf${i}", texture="${opt.root||'../../'}tex/${p.tex}.png", color="#ffffff", roughness=0.7, wear=0)`,
 phone:(i,p,{opt})=>`ph${i} = box(0.112, 0.012, 0.226) | rot(90, 0, 0) | rot(-90, 0, 0) | bevel(all, 0.005, segs=4) | move(0, 0.0065, 0.113) | ${at(i)} | ${ma('phb',p.c||'#8f7bd6',.35)}\npf${i} = load("${opt.root||'../../'}tex/card.obj") | scale(0.102, 1, 0.214) | move(0, -0.0008, 0.113) | ${at(i)} | mat("pf${i}", texture="${opt.root||'../../'}tex/${p.tex}.png", color="#ffffff", roughness=0.35, emissive="#ffffff", emission=0.18, wear=0)`,
 laptop:(i,p,{opt})=>`lb${i} = box(0.250, 0.165, 0.010, z0=0) | bevel(vertical, 0.014, segs=6) | bevel(top_rim, 0.002, segs=3) | ${at(i)} | ${ma('lap','#a9bff5',.4)}\nll${i} = box(0.250, 0.0075, 0.166, z0=0) | bevel(all, 0.0034, segs=3) | rot(-14, 0, 0) | move(0, 0.080, 0.009) | ${at(i)} | ${ma('lap','#a9bff5',.4)}\nls${i} = load("${opt.root||'../../'}tex/card.obj") | scale(0.234, 1, 0.150) | move(0, -0.0046, 0.083) | rot(-14, 0, 0) | move(0, 0.080, 0.009) | ${at(i)} | mat("ls${i}", texture="${opt.root||'../../'}tex/${p.tex}.png", color="#ffffff", roughness=0.4, emissive="#ffffff", emission=0.18, wear=0)\nlk${i} = join([box(0.0150, 0.0150, 0.0030, z0=0.0095) | bevel(all, 0.0012, segs=2) | move(-0.095+0.019*c, -0.010-0.019*r, 0) for c in range(11) for r in range(3)]) | ${at(i)} | ${ma('keys','#fff6ea',.6)}`,
 // the little shop: awning in two colours, door, window
 shop:(i,p)=>`sw${i} = box(0.130, 0.090, 0.090, z0=0.006) | bevel(all, 0.004, segs=3) | ${at(i)} | ${ma('shopw',p.c||'#fff3e0',.7)}\nsb${i} = box(0.150, 0.110, 0.008, z0=0) | bevel(all, 0.003, segs=3) | ${at(i)} | ${ma('shopb','#c9b6f5',.6)}\nsa${i} = join([sphere(0.0125, segs=24, rings=16) | scale(1, 3.0, 1.5) | move(-0.0625+0.025*k, -0.046, 0.092) for k in range(0, 6, 2)]) | ${at(i)} | ${ma('awn1',p.a||'#ff8f7d',.6)}\nsc${i} = join([sphere(0.0125, segs=24, rings=16) | scale(1, 3.0, 1.5) | move(-0.0625+0.025*k, -0.046, 0.092) for k in range(1, 6, 2)]) | ${at(i)} | ${ma('awn2','#fff8ee',.6)}\nst${i} = box(0.142, 0.100, 0.018, z0=0.092) | bevel(all, 0.005, segs=4) | ${at(i)} | ${ma('awn1',p.a||'#ff8f7d',.6)}\nsd${i} = box(0.030, 0.004, 0.056, z0=0.008) | bevel(all, 0.0015, segs=2) | move(-0.032, -0.046, 0) | ${at(i)} | ${ma('door','#8fc9e8',.4)}\nse${i} = box(0.048, 0.004, 0.034, z0=0.028) | bevel(all, 0.0015, segs=2) | move(0.026, -0.046, 0) | ${at(i)} | mat("win", color="#ffeeb8", emissive="${p.shut?'#8f8577':'#ffd98a'}", emission=${p.shut?0:.9}, roughness=0.3)`,
 pin:(i,p)=>`pn${i} = join([sphere(0.036, segs=56, rings=36) | move(0, 0, 0.082), cone(0.0025, 0.0300, 0.066) | move(0, 0, 0.034)]) - (sphere(0.019, segs=40, rings=26) | move(0, -0.034, 0.083)) | ${at(i)} | ${ma('pin',p.c||'#ff7f73',.3,', clearcoat=0.5')}\npd${i} = sphere(0.0165, segs=36, rings=24) | scale(1, 0.4, 1) | move(0, -0.0265, 0.083) | ${at(i)} | ${ma('pind','#fff8ee',.4)}`,
 // wooden peg people = customers; n of them, growing one by one from `in`
 people:(i,p,{A,T})=>{const c=['#ffb3a7','#a9d8f5','#ffe09a','#b9e6c9','#d3c0fa','#ffc9e0'],n=p.n,a=T(p.in),gap=p.gap??.09,o=[];for(let k=0;k<n;k++){A(`PK${i}_${k}`,t=>pop(t,a+k*gap));const q=p.pos?p.pos[k]:[(k%(p.cols||6))*(p.dx||.036)+(floor(k/(p.cols||6))%2)*.018,floor(k/(p.cols||6))*(p.dy||.034),0];A(`PQ${i}_${k}`,t=>{const mv=p.walk?ss((t-T(p.walk[0])-k*(p.walk[3]??.07))/(p.walk[2]||.7)):0,to=p.walk?p.walk[1]:[0,0,0];return[q[0]+to[0]*mv,q[1]+to[1]*mv,abs(sin(mv*PI*3))*.014*(mv>0&&mv<1?1:0)]});const tf=`scale(PK${i}_${k}) | move(PQ${i}_${k}[0], PQ${i}_${k}[1], PQ${i}_${k}[2]) | ${at(i)}`;o.push(`pb${i}_${k} = revolve([(0,0),(0.0120,0),(0.0128,0.004),(0.0108,0.022),(0.0070,0.032),(0,0.034)], segs=36) | ${tf} | ${ma('peg'+k%6,c[(k+(p.c0||0))%6],.6)}`,`ph${i}_${k} = sphere(0.0108, segs=30, rings=20, at=(0, 0, 0.0400)) | ${tf} | ${ma('pegh',['#e8b08a','#cf8f68','#dd9f78'][k%3],.6)}`)}return o.join('\n')},
 coins:(i,p,{A,T})=>{A('PN'+i,t=>p.grow?max(1,Math.round(mix(p.from||1,p.n,cl((t-T(p.grow[0]))/(p.grow[1]||.8))))):p.n);return`co${i} = join([(cyl(0.0190, 0.0050, segs=48, z0=0) | bevel(all, 0.0014, segs=3)) + (torus(0.0128, 0.0010, segs=40, rings=8) | move(0, 0, 0.0050)) | move(0.0018*(rand(k, seed=${i})-0.5), 0.0018*(rand(k, seed=${i+40})-0.5), 0.0053*k) for k in range(PN${i})]) | ${at(i)} | ${ma('coin','#ffd06b',.35,', metallic=0.15, clearcoat=0.3')}`},
 star:(i,p)=>`sr${i} = extrude2d([((0.030 if k % 2 == 0 else 0.0135)*sin(radians(36*k)), (0.030 if k % 2 == 0 else 0.0135)*cos(radians(36*k))) for k in range(10)] | fillet2d(0.0035), z0=-0.006, z1=0.006) | bevel(all, 0.0025, segs=3) | rot(90, 0, 0) | move(0, 0, 0.032) | ${at(i)} | ${ma('star',p.c||'#ffcf5c',.35,', clearcoat=0.4')}`,
 key:(i,p)=>`ky${i} = join([torus(0.022, 0.0062, segs=56, rings=18) | rot(90, 0, 0) | move(0, 0, 0.090), cyl(0.0056, 0.066, segs=28, z0=0.004), box(0.018, 0.0080, 0.0085) | bevel(all, 0.0018, segs=2) | move(0.011, 0, 0.012), box(0.014, 0.0080, 0.0085) | bevel(all, 0.0018, segs=2) | move(0.009, 0, 0.029)]) | ${at(i)} | ${ma('key',p.c||'#ffcf5c',.3,', metallic=0.2, clearcoat=0.4')}`,
 magnet:(i,p)=>`mg${i} = arc_tube((0, 0, 0.040), 0.030, 0.030, start=0, end=180, r=0.0125) | ${at(i)} | ${ma('mag','#ff7f73',.35)}\nmh${i} = join([cyl(0.0125, 0.020, segs=32, z0=0.020) | move(s*0.030, 0, 0) for s in (-1, 1)]) | ${at(i)} | ${ma('magt','#eef0f6',.35)}`,
 box:(i,p)=>`bx${i} = box(${p.w||.09}, ${p.d||.07}, ${p.h||.03}, z0=0) | bevel(all, ${p.b||.006}, segs=4) | ${at(i)} | ${ma('bx'+i,p.c||'#ffd9a3',p.ro||.6)}`,
 cup:(i,p)=>`cu${i} = revolve([(0, 0), (0.026, 0), (0.030, 0.004), (0.0325, 0.060), (0.0300, 0.060), (0.0275, 0.008), (0, 0.007)], segs=72) | ${at(i)} | ${ma('cup',p.c||'#f3a7a0',.4,', clearcoat=0.4')}\nct${i} = cyl(0.0295, 0.002, segs=56) | move(0, 0, 0.050) | ${at(i)} | ${ma('tea','#b97c55',.25)}`,
 heart:(i,p)=>`hr${i} = join([sphere(0.017, segs=40, rings=26) | scale(1, 0.62, 1.42) | rot(0, s*38, 0) | move(s*0.0115, 0, 0.034) for s in (-1, 1)]) | ${at(i)} | ${ma('heart',p.c||'#ff7f8f',.35,', clearcoat=0.4')}`,
 bell:(i,p)=>`be${i} = revolve([(0, 0.058), (0.010, 0.056), (0.020, 0.044), (0.024, 0.024), (0.034, 0.006), (0.034, 0.0), (0, 0.0)], segs=64) | ${at(i)} | ${ma('bell','#ffcf5c',.3,', clearcoat=0.4')}\nbc${i} = sphere(0.0080, segs=24, rings=16, at=[(0, 0, -0.004), (0, 0, 0.062)]) | ${at(i)} | ${ma('bellc','#f3a53c',.3)}`,
 lens:(i,p)=>`lr${i} = join([torus(0.040, 0.0068, segs=72, rings=20) | rot(90, 0, 0) | move(0, 0, 0.120), ${ct([[0,0,.076,.0068],[0,0,.040,.0085],[0,0,.006,.0090]],24)}]) | ${at(i)} | ${ma('lensr',p.c||'#a487ee',.35)}\nlg${i} = cyl(0.039, 0.004, axis=y, segs=64) | move(0, 0, 0.120) | ${at(i)} | mat("lensg", color="#dff1ff", alpha=0.35, roughness=0.05)`,
 plant:(i,p)=>`pp${i} = revolve([(0, 0), (0.022, 0), (0.028, 0.040), (0.031, 0.040), (0.031, 0.048), (0, 0.046)], segs=56) | ${at(i)} | ${ma('pot',p.c||'#ff9f8f',.6)}\npl${i} = join([sphere(0.015, segs=30, rings=20) | scale(0.62, 0.30, 1.75) | rot(0, 34*sin(radians(72*k)), 0) | rot(-26*cos(radians(72*k)), 0, 0) | move(0.013*sin(radians(72*k)), 0.013*cos(radians(72*k)), 0.068) for k in range(5)]) | ${at(i)} | ${ma('leafy','#7fcfa4',.6)}`,
 board:(i,p,{opt,A,T,frames})=>{const seq=p.tex.map(([a,n])=>[T(a),n]);A('BX'+i,t=>{let n=seq[0][1];for(const[a,m]of seq)if(t>=a)n=m;return`"${opt.root||'../../'}tex/${n}.png"`});const w=p.w||.34,h=p.h||.255;return`bb${i} = box(${w+.024}, 0.018, ${h+.024}) | bevel(all, 0.007, segs=5) | move(0, 0.0095, ${h/2+.012}) | ${at(i)} | ${ma('bframe',p.c||'#fff6ea',.6)}\nbf${i} = load("${opt.root||'../../'}tex/card.obj") | scale(${w}, 1, ${h}) | move(0, -0.0008, ${h/2+.012}) | ${at(i)} | mat("bf${i}", texture=BX${i}, color="#ffffff", roughness=0.8, wear=0)`}
};
