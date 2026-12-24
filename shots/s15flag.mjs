import{M,P,mav,NIGHT,head,cam,out,WALL,MERLON,k,mix,rnd,PO,arm}from'./env.mjs';
// the bhagwa goes up
export const fires=t=>[[-3.4,.2],[3.6,.1]].map(([x,y],i)=>({p:P(x,y,1.45),seed:i,w:.13,h:.75,s:2.0,pw:1.2}));
export const extra=t=>{const z=mix(1.6,4.3,k(t,-.1,1.25)),rows=[],N=44,K=22;const H=.95,W=1.75,pt=(u,v)=>{const cut=v<.5?1-.42*(v/.5):.58+.42*((v-.5)/.5),x=u*W*mix(1,cut,1);return[.05+x*(.93+.05*Math.sin(t*5)),z+H*(.5-v)-.10*u*u+.05*Math.sin(u*5-t*8)*u,.17*u*Math.sin(u*6.2-t*9.5+v*1.4)+.07*u*Math.sin(u*13-t*15+v*3)]};const m=M.mesh();for(const s of[1,-1]){const v0=m.v.length;for(let i=0;i<=N;i++)for(let j=0;j<=K;j++){const p=pt(i/N,j/K);m.v.push([p[0],p[1],p[2]+s*.003]);m.t.push([i/N*W,j/K*H])}for(let i=0;i<N;i++)for(let j=0;j<K;j++){const a=v0+i*(K+1)+j,b=a+1,c=a+K+1,d=c+1;s>0?m.f.push(a,b,d,a,b,d,a,d,c,a,d,c):m.f.push(a,d,b,a,d,b,a,c,d,a,c,d)}}return{flag:{m,mat:'smooth(70) | mat("silk", texture="tex/cloth.png", bump_tex="tex/clothb.png", bump=0.8, color="#f0701a", roughness=0.8, sheen=0.4, subsurface=0.2, sss_radius=(0.01,0.004,0.001))'}}};
export const men=t=>[[-1.15,.9,14],[1.25,1.0,-16],[-2.2,1.3,10],[2.35,1.4,-10],[.55,1.5,-4]].map(([x,y,w],i)=>mav(i,{pose:M.stand({head:[0,-24,0],shout:1,right:arm(PO.raise),lean:-3,breath:Math.sin(t*4+i)}),lod:i<2?0:1,at:P(x,y,0),yaw:w}));
export const pipe=t=>{const q=k(t,0,2);return head()+MERLON+WALL('wall',-14,14,-.45,.0,5,'#6a6054')+`walk = box(30,5,0.4) | move(0,2.4,-0.2) | mat("stonework", shader="brick", color="#4d463e", color2="#2a2622", scale=3.2, bump=1.8)
pole = tube([(0.03,0,-0.5),(0.03,0,5.1)], [0.038,0.028], segs=16) | mat("timber", color="#5b4028", roughness=0.8)
finial = sphere(0.06, segs=20, rings=14) | scale(1,1,1.5) | move(0.03,0,5.18) | mat("brass", color="#b98a3a", metallic=1, roughness=0.3)
light("area", at=(-2.6,-3.2,1.2), look=(0.6,0,3.6), size=0.9, power=260, color="#ff9a4e")
light("area", at=(3.4,3.0,5.6), look=(0.6,0,3.4), size=1.2, power=220, color="#9db9ee")
world(top="#0d1730", horizon="#c0683a", bottom="#1a1620", strength=0.75, glow=(0.9,0.42,0.16), glow_height=0.16)
`+cam([mix(-1.0,-.6,q),mix(-5.6,-5.0,q),mix(-.6,.2,q)],[.55,0,mix(2.7,3.35,q)],50,.004,5.3)+out(.55)};
