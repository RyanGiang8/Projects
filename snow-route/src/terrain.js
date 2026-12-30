// Shape of the land past the last street. No imports, so the loading worker can use it too
let S=77;const R=()=>(S=(S*16807)%2147483647)/2147483647;const G=Float32Array.from({length:65536},R);
export const seeded=()=>{let s=S;return ()=>(s=(s*16807)%2147483647)/2147483647};
export const vn=(x,y)=>{const i=Math.floor(x),k=Math.floor(y),a=x-i,b=y-k,u=a*a*(3-2*a),v=b*b*(3-2*b),g=(p,q)=>G[((q&255)<<8)|(p&255)];return (g(i,k)*(1-u)+g(i+1,k)*u)*(1-v)+(g(i,k+1)*(1-u)+g(i+1,k+1)*u)*v};
const ridge=(x,y,o)=>{let s=0,a=.5,f=1,w=1;for(let i=0;i<o;i++){let n=1-Math.abs(vn(x*f+i*17.3,y*f+i*9.1)*2-1);n*=n*w;w=Math.min(1,n*2);s+=n*a;a*=.5;f*=2.07}return s};
const PEAKS=[[-700,-4300,1150,1500],[1100,-4700,1080,1400],[4300,-5200,1420,1700],[-2300,-6400,1580,1200],[-4700,-7300,1660,620],[-5350,-7450,1640,600],[-6100,-4600,1220,1800],[2600,-7600,1650,1500],[7000,-6800,1500,2000],[500,-8200,1500,2200]];
export const WATER=-104;
export function height(x,z){ // continues the neighbourhood's own slope
  let y=-.07*z+.5*Math.sin(x/52+.6)*Math.cos(z/61)+.3*Math.sin((x+z)/37+1.3)+.35;const n=-z-140;
  if(n>0){const t=Math.min(1,n/1400);y+=n*.06*t+Math.max(0,n-300)*.035;let m=0;for(const [px,pz,h,r] of PEAKS){const d=Math.hypot(x-px,(z-pz)*1.15)/r;m=Math.max(m,h/(1+d*d*1.35)*1.0)}const k=Math.min(1,Math.max(0,(n-700)/2600)),wx=x+260*vn(x/900,z/900),wz=z+260*vn(x/900+9,z/900+5),rr=ridge(wx/1750+3.1,wz/1750+1.7,7),r2=ridge(wx/620+8,wz/620+2,5);y=y*(1-k)+(m*(.40+.86*rr)+rr*230+r2*170*Math.min(1,m/900))*k+y*k*.15}
  else if(z>144){const q=z-144;y=-9.7-q*.0482;if(z>4700){const c=Math.min(1,(z-4700)/200);y=WATER-12+c*22}if(x<-1500&&x>-4600&&z>3900&&z<5400)y=Math.max(y,WATER+Math.min(46,(z-3900)*.2,(x+4600)*.12,(-1500-x)*.12));if(z>7600)y+=(z-7600)*.03}
  if(Math.abs(x)>1600&&n<=0&&z<4700)y+=(Math.abs(x)-1600)*.012*Math.min(1,Math.max(0,(1900-z)/1500));
  return y}
/** the rings of ground around the map, as plain arrays */
export function rings(W,D){const A=640,P=[],I=[];let n=0;for(let r=118;r<11500;r*=r<2500?1.045:1.021){for(let i=0;i<=A;i++){const a=i/A*Math.PI*2,x=Math.cos(a)*r,z=Math.sin(a)*r,d=Math.min(W/2-Math.abs(x),D/2-Math.abs(z));let y=height(x,z);y-=d>-1?Math.min(6,(d+1)*.6)+.25:.05;P.push(x,y,z)}n++}
  for(let k=0;k<n-1;k++)for(let i=0;i<A;i++){const a=k*(A+1)+i,b=a+1,c=a+A+1,d=c+1;I.push(a,b,c,b,d,c)}
  const p=new Float32Array(P),ix=new Uint32Array(I),N=new Float32Array(p.length);for(let q=0;q<ix.length;q+=3){const a=ix[q]*3,b=ix[q+1]*3,c=ix[q+2]*3,ux=p[c]-p[b],uy=p[c+1]-p[b+1],uz=p[c+2]-p[b+2],vx=p[a]-p[b],vy=p[a+1]-p[b+1],vz=p[a+2]-p[b+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;for(const o of [a,b,c]){N[o]+=nx;N[o+1]+=ny;N[o+2]+=nz}}
  for(let i=0;i<N.length;i+=3){const l=Math.hypot(N[i],N[i+1],N[i+2])||1;N[i]/=l;N[i+1]/=l;N[i+2]/=l}return {p,N,ix}}
