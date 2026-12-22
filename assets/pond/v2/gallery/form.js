/* The shape of the white building, and nothing else: no colour, no light, no page. bake.js works out how daylight settles on it, hall.js puts it on screen.
   Metres, y up. The great hall runs along -z from 0. Everything is made for the right-hand side (x > 0) and mirrored for the left. */
export const BAY=3.5, MOD=BAY*4, WX=5.15, SX=5.75, HALF=2.5, SB=1.2, CROWN=10.6, SLOT=.42;   // WX: face of the hall wall. SX: where a side hall begins. SB: one step of a side hall
const {PI,sin,cos,abs,min,max,sqrt,pow,hypot}=Math, lerp=(a,b,t)=>a+(b-a)*t, clamp=(x,a=0,b=1)=>min(b,max(a,x)), smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], unit=a=>{const l=hypot(...a)||1;return[a[0]/l,a[1]/l,a[2]/l]};

class Form{ constructor(){this.P=[];this.N=[];this.X=[];this.G=[]} get n(){return this.P.length/3}   // G: 1 = this face gives off light
  /* a smooth sheet, f(u,v) -> point. to(p): roughly which way it faces */
  sheet(f,nu,nv,to,o={}){ const us=Array.isArray(nu)?nu:Array.from({length:nu+1},(_,i)=>i/nu), vs=Array.isArray(nv)?nv:Array.from({length:nv+1},(_,i)=>i/nv), b=this.n, e=1e-3, w=us.length;
    const pts=vs.map(v=>us.map(u=>f(u,v))); let sg=0; const ns=vs.map((v,j)=>us.map((u,i)=>{ const du=sub(f(min(1,u+e),v),f(max(0,u-e),v)), dv=sub(f(u,min(1,v+e)),f(u,max(0,v-e))); let n=unit(cross(du,dv)); const t=typeof to==='function'?to(pts[j][i]):to; sg+=dot(n,t); return n }));
    const s=sg<0?-1:1; vs.forEach((_,j)=>us.forEach((_,i)=>{ this.P.push(...pts[j][i]); this.N.push(...ns[j][i].map(c=>c*s)); this.G.push(o.glow||0) }));
    for(let j=0;j<vs.length-1;j++)for(let i=0;i<w-1;i++){ const a=b+j*w+i,c=a+w; if(s>0)this.X.push(a,a+1,c+1,a,c+1,c);else this.X.push(a,c+1,a+1,a,c,c+1) } return this }
  /* a block, each face cut finely enough to carry its own shade */
  block(x0,x1,y0,y1,z0,z1,g=.4,skip=''){ const n=l=>max(1,Math.round(abs(l)/g)), nx=n(x1-x0),ny=n(y1-y0),nz=n(z1-z0), X=u=>lerp(x0,x1,u),Y=u=>lerp(y0,y1,u),Z=u=>lerp(z0,z1,u);
    if(!skip.includes('x'))this.sheet((u,v)=>[x0,Y(v),Z(u)],nz,ny,[-1,0,0]); if(!skip.includes('X'))this.sheet((u,v)=>[x1,Y(v),Z(u)],nz,ny,[1,0,0]); if(!skip.includes('y'))this.sheet((u,v)=>[X(u),y0,Z(v)],nx,nz,[0,-1,0]); if(!skip.includes('Y'))this.sheet((u,v)=>[X(u),y1,Z(v)],nx,nz,[0,1,0]); if(!skip.includes('z'))this.sheet((u,v)=>[X(u),Y(v),z0],nx,ny,[0,0,-1]); if(!skip.includes('Z'))this.sheet((u,v)=>[X(u),Y(v),z1],nx,ny,[0,0,1]); return this }
  /* a blade: a softly squared oval drawn along a line. deep(p,T): the way its depth points */
  blade(path,size,deep,ns=12){ const b=this.n,m=path.length,k=2/2.7,S=(c)=>Math.sign(c)*pow(abs(c),k); path.forEach((p,i)=>{ const T=unit(sub(path[min(m-1,i+1)],path[max(0,i-1)])); let D=deep(p,T); D=unit(sub(D,T.map(c=>c*dot(D,T)))); const W=cross(T,D),[w,d]=size(i/(m-1)); for(let s=0;s<ns;s++){ const a=s/ns*2*PI,c=cos(a),q=sin(a),u=S(c)*d/2,v=S(q)*w/2; this.P.push(p[0]+D[0]*u+W[0]*v,p[1]+D[1]*u+W[1]*v,p[2]+D[2]*u+W[2]*v); const nu=Math.sign(c)*pow(abs(c),2-k)/d,nv=Math.sign(q)*pow(abs(q),2-k)/w; this.N.push(...unit([0,1,2].map(j=>D[j]*nu+W[j]*nv))); this.G.push(0) } });
    for(let i=0;i<m-1;i++)for(let s=0;s<ns;s++){ const a=b+i*ns+s,c=b+i*ns+(s+1)%ns; this.X.push(a,c,c+ns,a,c+ns,a+ns) } return this }
  done(){ return {P:new Float32Array(this.P),N:new Float32Array(this.N),X:new Uint32Array(this.X),G:new Uint8Array(this.G)} } }

/* a wall with an opening in it. Both outlines are found by looking outward from one point of the opening */
const cast=(inside,cx,cy,a,far)=>{ let lo=0,hi=far; for(let i=0;i<34;i++){const m=(lo+hi)/2;inside(cx+cos(a)*m,cy+sin(a)*m)?lo=m:hi=m} return lo };
const angles=(a0,a1,n,extra)=>[...Array.from({length:n+1},(_,i)=>lerp(a0,a1,i/n)),...extra.filter(a=>a>a0+1e-4&&a<a1-1e-4)].sort((a,b)=>a-b).filter((a,i,A)=>!i||a-A[i-1]>1e-3);
function holed(F,hole,wall,corners,c,map,to,o={}){ const full=!!o.full,a0=full?-PI/2:0,a1=full?PI*1.5:PI, A=angles(a0,a1,o.n||44,corners.map(([x,y])=>{let a=Math.atan2(y-c[1],x-c[0]);if(full&&a<-PI/2)a+=2*PI;return a})), rh=A.map(a=>cast(hole,c[0],c[1],a,30)), rw=A.map(a=>cast(wall,c[0],c[1],a,60)), at=(R,u)=>{const t=u*(A.length-1),i=min(A.length-2,Math.floor(t)),f=t-i;return lerp(R[i],R[i+1],f)}, us=A.map((_,i)=>i/(A.length-1));
  const pt=(R,u)=>{const a=at(A,u),r=at(R,u);return[c[0]+cos(a)*r,c[1]+sin(a)*r]}; const edge=u=>pt(rh,u); F.sheet((u,v)=>{const p=edge(u),q=pt(rw,u),k=pow(v,o.pow||1.5);return map(lerp(p[0],q[0],k),lerp(p[1],q[1],k),0)},us,o.rows||6,to); return {us,edge} }
/* the thickness of the wall inside the opening, rounded over at its lip */
const reveal=(F,h,depth,flare,map,c,n=5)=>F.sheet((u,v)=>{ const p=h.edge(u), k=1-flare*pow(v,.7); return map(c[0]+(p[0]-c[0])*k,p[1]*(1-flare*.4*pow(v,.7)*(c[1]?0:1))+(c[1]?(c[1]-p[1])*(1-k):0),depth*v) },h.us,n,o=>[0,0,0].map((_,i)=>map.mid[i]-o[i]));

/* ---- lines everything follows ---- */
const Bz=(a,b,c,d,t)=>{const s=1-t;return a*s*s*s+3*b*s*s*t+3*c*s*t*t+d*t*t*t};
const RX=4.72, vault=t=>[Bz(RX,RX+.05,3.15,.82,t),Bz(2.4,7.1,9.5,CROWN,t)];   // from the head of a column up to the skylight
const vnorm=t=>{const a=vault(max(0,t-.01)),b=vault(min(1,t+.01)),d=[b[0]-a[0],b[1]-a[1]],l=hypot(...d);return[d[1]/l,-d[0]/l]};
export const shell=t=>{const p=vault(t),n=vnorm(t),k=lerp(.46,.40,t);return[p[0]+n[0]*k,p[1]+n[1]*k]};
export const outline=y=>{ if(y<=4.2)return WX; let lo=0,hi=1; for(let i=0;i<30;i++){const m=(lo+hi)/2;shell(m)[1]<y?lo=m:hi=m} return y>shell(1)[1]?0:shell(lo)[0] };
export const inArch=(x,y)=>{ const hw=1.28,ys=2.15,yt=3.78; if(y<-.001||y>=yt)return false; const s=clamp((y-ys)/(yt-ys)); return abs(x)<hw*pow(1-pow(s,2.05),.70) };
export const inWindow=(x,y)=>{ const hw=1.42,ys=2.10,yt=3.92; if(y<.32||y>=yt)return false; const s=clamp((y-ys)/(yt-ys)); return abs(x)<hw*pow(1-pow(s,2.05),.70) };   // wide and low, so you see out of it from down the hall
const sideV=t=>[Bz(HALF,HALF,2.0,SLOT,t),Bz(3.05,4.05,4.42,4.50,t)];

/* ---- the pieces ---- */
/* one column, opening into four ribs that carry the roof, with its share of roof and skylight. z: from -1.75 to 1.75 about the column */
export function fan(){ const F=new Form(), n=26, T0=1.35/ (1.35+9.2); for(let i=0;i<4;i++){ const o=i-1.5, path=[]; for(let j=0;j<=7;j++)path.push([RX,2.4*j/7,0]); for(let j=1;j<=n;j++){const p=vault(j/n);path.push([p[0],p[1],0])} const N=path.length-1; for(const p of path)p[2]=o*lerp(.150,.875,pow(smooth(1.7,CROWN+1.2,p[1]),1.12)/pow(smooth(1.7,CROWN+1.2,CROWN),1.12));
    F.blade(path,t=>[lerp(.115,.085,smooth(.2,1,t)),lerp(.40,.24,smooth(.12,.95,t))+.10*sin(PI*smooth(.18,.85,t))+.16*(1-smooth(0,.09,t))],(p,T)=>p[1]<2.5?[-1,0,0]:[-p[0]*.35-.8,-.62,0],12) }
  F.sheet((u,v)=>{const p=shell(lerp(.128,1,v));return[p[0],p[1],lerp(1.75,-1.75,u)]},10,16,[-1,-1,0]);
  F.block(.70,.94,CROWN-.16,CROWN+.26,-1.75,1.75,.45,'zZ'); for(let i=0;i<4;i++){ const z=(i-1.5)*.875; F.sheet((u,v)=>[lerp(0,.72,u),CROWN+.18-.34*v-.10*cos(u*PI/2),z-.035],3,2,[0,0,-1]);F.sheet((u,v)=>[lerp(0,.72,u),CROWN+.18-.34*v-.10*cos(u*PI/2),z+.035],3,2,[0,0,1]);F.sheet((u,v)=>[lerp(0,.72,u),CROWN-.16-.10*cos(u*PI/2),z-.035+.07*v],3,1,[0,-1,0]) }
  F.sheet((u,v)=>[lerp(0,1.1,u),CROWN+.44,lerp(-1.75,1.75,v)],2,4,[0,-1,0],{glow:1}); return F.done() }
/* a bay of wall between two columns. Its middle is z = 0. kind: door | window | plain */
export function wall(kind){ const F=new Form(), map=(a,b,d)=>[WX+d,b,a]; map.mid=[WX+.3,1.6,0]; const rect=(a,b)=>abs(a)<1.75&&b<4.24;
  if(kind==='plain')F.sheet((u,v)=>[WX,v*4.24,lerp(-1.75,1.75,u)],12,14,[-1,0,0]);
  else if(kind==='window'){ const c=[0,1.75], h=holed(F,inWindow,(a,b)=>rect(a,b)&&b>0,[[1.75,4.24],[-1.75,4.24],[-1.75,0],[1.75,0],[1.42,.32],[-1.42,.32]],c,map,[-1,0,0],{full:1,n:60,rows:7}); reveal(F,h,.32,.05,map,c,5);
    for(const a of[-.47,.47])F.block(WX+.22,WX+.26,.31,3.72,a-.013,a+.013,.4,'yY'); F.block(WX+.222,WX+.258,2.438,2.462,-1.34,1.34,.4,'zZ');
    F.sheet((u,v)=>{const p=h.edge(u);return[WX+.37,c[1]+(p[1]-c[1])*v,p[0]*v]},h.us,2,[-1,0,0],{glow:6}) }
  else { const h=holed(F,inArch,rect,[[1.75,4.24],[-1.75,4.24]],[0,0],map,[-1,0,0]); reveal(F,h,SX-WX,.10,map,[0,0]) }
  if(kind!=='door')F.block(WX-.07,WX+.02,0,.13,-1.75,1.75,.4,'XyzZ'); else for(const s of[-1,1])F.block(WX-.07,WX+.02,0,.13,s<0?-1.75:1.30,s<0?-1.30:1.75,.4,'Xy');
  // a ledge above, with a line of light hidden on top of it
  F.sheet((u,v)=>{const a=v*PI*.5;return[WX+.02-.24*pow(sin(a),.8),4.18+.12*(1-pow(cos(a),.8)),lerp(-1.75,1.75,u)]},10,5,[-1,-1,0]); F.sheet((u,v)=>[lerp(WX-.22,WX-.17,v),4.30,lerp(-1.75,1.75,u)],10,1,[0,1,0]); F.sheet((u,v)=>[lerp(WX-.17,WX+.10,v),4.29,lerp(-1.75,1.75,u)],10,1,[0,1,0],{glow:2}); return F.done() }
export const floorBay=()=>new Form().sheet((u,v)=>[u*WX,0,lerp(1.75,-1.75,v)],18,12,[0,1,0]).done();
/* one step of a side hall: calm wall, then the same ribs, closing on a slot of light. z from .6 to -.6 */
export function side(){ const F=new Form(), Z=v=>lerp(.6,-.6,v); F.sheet((u,v)=>[HALF,u*3.05,Z(v)],12,3,[-1,0,0]); F.sheet((u,v)=>{const p=sideV(u);return[p[0],p[1],Z(v)]},14,4,[-1,-1,0]); F.block(HALF-.05,HALF+.02,0,.11,-.6,.6,.4,'XyzZ');
  const path=[]; for(let j=0;j<=16;j++){const t=j/16,p=sideV(t),q=sideV(min(1,t+.01)),r=sideV(max(0,t-.01)),d=unit([q[0]-r[0],q[1]-r[1],0]);path.push([p[0]-d[1]*.03,p[1]+d[0]*.03,0])} path.unshift([HALF-.005,2.72,0],[HALF-.02,2.9,0]); F.blade(path,t=>[lerp(.02,.085,smooth(0,.16,t)),lerp(.02,.30,smooth(0,.55,t))],(p,T)=>[-T[1],T[0],0],10);
  F.sheet((u,v)=>[SLOT,lerp(4.40,4.95,u),Z(v)],2,3,[-1,0,0]); F.sheet((u,v)=>[SLOT*lerp(0,1,u),4.95,Z(v)],2,2,[0,-1,0],{glow:3}); return F.done() }
export const floorSide=()=>new Form().sheet((u,v)=>[u*HALF,0,lerp(.6,-.6,v)],10,4,[0,1,0]).done();
/* the end of a side hall: a round window of light, and a bench. Stands at z = 0 and faces +z. Both halves */
export function sideEnd(){ const F=new Form(), map=(a,b,d)=>[a,b,-d]; map.mid=[0,1.95,-.2]; const cy=1.95,R=1.12, h=holed(F,(x,y)=>hypot(x,y-cy)<R,(x,y)=>abs(x)<HALF+.05&&y<5&&y>0,[[HALF+.05,5],[-HALF-.05,5],[-HALF-.05,0],[HALF+.05,0]],[0,cy],map,[0,0,1],{full:1,n:56,rows:7}); reveal(F,h,.42,.10,map,[0,cy],5);
  F.sheet((u,v)=>{const a=u*2*PI;return[cos(a)*R*v*1.05,cy+sin(a)*R*v*1.05,-.46]},24,2,[0,0,1],{glow:4}); F.block(-1.15,1.15,.36,.46,.72,1.18,.2); for(const s of[-1,1])F.block(s*.86-.05,s*.86+.05,0,.36,.76,1.14,.2,'yY'); return F.done() }
/* the wall beside the way in, seen on the walk back out. Faces -z, at z = 0 */
export function sideIn(){ const F=new Form(), map=(a,b,d)=>[a,b,d], hole=(x,y)=>inArch(x/.9,y/.96); map.mid=[0,1.6,0]; holed(F,hole,(x,y)=>abs(x)<HALF+.05&&y<5,[[HALF+.05,5],[-HALF-.05,5]],[0,0],map,[0,0,-1],{rows:7}); return F.done() }
/* the far end of the great hall: one great round opening, with a step before it. At z = 0, faces +z */
export const EYE_Y=3.95, EYE_R=3.15;
export function hallEnd(){ const F=new Form(), map=(a,b,d)=>[a,b,-d]; map.mid=[0,EYE_Y,-.4]; const cy=EYE_Y,R=EYE_R, X=5.8,Y=11.6; const h=holed(F,(x,y)=>hypot(x,y-cy)<R,(x,y)=>abs(x)<X&&y<Y&&y>0,[[X,Y],[-X,Y],[-X,0],[X,0]],[0,cy],map,[0,0,1],{full:1,n:88,rows:12,pow:1.3}); reveal(F,h,.9,.10,map,[0,cy],7);
  F.sheet((u,v)=>{const a=u*2*PI,b=v*2*PI,r=R+.10+.10*cos(b);return[cos(a)*r,cy+sin(a)*r,.10*sin(b)]},80,8,p=>{const l=hypot(p[0],p[1]-cy)||1;const q=(R+.10)/l;return[p[0]-p[0]*q,(p[1]-cy)-(p[1]-cy)*q,p[2]]});
  const dais=(r,y0,y1)=>{ F.sheet((u,v)=>{const a=lerp(0,PI,u);return[cos(a)*r,lerp(y0,y1,v),sin(a)*r*.62]},44,2,p=>[p[0],0,p[2]]); F.sheet((u,v)=>{const a=lerp(0,PI,u);return[cos(a)*r*v,y1,sin(a)*r*.62*v]},44,8,[0,1,0]) }; dais(4.3,0,.13); dais(3.75,.13,.26);
  F.sheet((u,v)=>{const a=u*2*PI;return[cos(a)*R*v,cy+sin(a)*R*v,-1.0]},32,4,[0,0,1],{glow:5}); return F.done() }
/* the front of the hall, on the platform. At z = 0, faces +z */
export function front(){ const F=new Form(), map=(a,b,d)=>[a,b,-d]; map.mid=[0,3,-.3]; const X=7,Y=12.6, h=holed(F,(x,y)=>y>=0&&y<shell(1)[1]&&abs(x)<outline(y)-.02,(x,y)=>abs(x)<X&&y<Y,[[X,Y],[-X,Y]],[0,0],map,[0,0,1],{n:90,rows:7}); return F.done() }
export const PIECES={fan,door:()=>wall('door'),window:()=>wall('window'),plain:()=>wall('plain'),floorBay,side,floorSide,sideEnd,sideIn,hallEnd,front};
