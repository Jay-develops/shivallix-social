// a thin rounded screen with UVs so the page picture sits on it exactly
import fs from 'fs';const W=.071,H=.157,R=.009,T=.0004,o=[];
for(const[cx,cy,a0]of[[W/2-R,H/2-R,0],[-W/2+R,H/2-R,90],[-W/2+R,-H/2+R,180],[W/2-R,-H/2+R,270]])for(let i=0;i<=8;i++){const a=(a0+i*11.25)*Math.PI/180;o.push([cx+R*Math.cos(a),cy+R*Math.sin(a)])}
const n=o.length;let s='';for(const z of[T,0])for(const[x,y]of o)s+=`v ${x.toFixed(6)} ${y.toFixed(6)} ${z}\n`;for(const[x,y]of o)s+=`vt ${(x/W+.5).toFixed(5)} ${(y/H+.5).toFixed(5)}\n`;
const f=a=>'f '+a.map(([v,t])=>v+'/'+t).join(' ')+'\n';s+=f(o.map((_,i)=>[i+1,i+1]));s+=f(o.map((_,i)=>[2*n-i,n-i]));for(let i=0;i<n;i++){const j=(i+1)%n;s+=f([[n+i+1,i+1],[n+j+1,j+1],[j+1,j+1],[i+1,i+1]])}
fs.writeFileSync('screen.obj',s);
