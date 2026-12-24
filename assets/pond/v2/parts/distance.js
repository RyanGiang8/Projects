// Sky, clouds and everything beyond z=-60: painted cumulus, sky dome, hills, river, blue ranges, snow mountain.
import {THREE,PAL,SUN,U,GLSL,uniforms,rng,noise,fbm,lerp,clamp,smooth,groundY,streamX,shore,merge} from '../kit.js'; import { given } from './ahead.js';

/* ------------------------------------------------------------------ painted masses (clouds, and forest canopy)
   A mass is a family of billows: big forms carry medium ones, which carry small knobs along their sunlit rims. Each
   billow is a cap that melts downward into the body, so only its crest draws an edge. Light is mixed down the family
   (big form first, detail second), billows cast shadows on each other, and the result is cut into a few flat tones.
   The fields are computed at reduced size; the tone cut and the outline are resolved at full size, so edges stay crisp. */
const NT=256, LX=-.56,LY=-.62,LZ=.55; let NA,NB,NS;
function tables(){ if(NA)return; const r=rng(77), lat=(n,m)=>{const g=new Float32Array(n*m);for(let i=0;i<n*m;i++)g[i]=r()*2-1;const o=new Float32Array(NT*NT);
    for(let y=0;y<NT;y++){const v=y/NT*m,j=v|0;let f=v-j;f=f*f*(3-2*f);const a=j*n,b=((j+1)%m)*n;for(let x=0;x<NT;x++){const u=x/NT*n,i=u|0,k=(i+1)%n;let e=u-i;e=e*e*(3-2*e);const p=g[a+i]+(g[a+k]-g[a+i])*e,q=g[b+i]+(g[b+k]-g[b+i])*e;o[y*NT+x]=p+(q-p)*f}}return o};
  const mix=(l)=>{const o=new Float32Array(NT*NT);for(const [t,w] of l)for(let i=0;i<o.length;i++)o[i]+=t[i]*w;return o};
  NA=mix([[lat(10,10),.8],[lat(22,22),.45]]); NB=mix([[lat(36,36),.7],[lat(78,78),.45]]); NS=mix([[lat(5,44),.7],[lat(12,90),.5]]); }
const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const CLOUD={ stops:[.20,.38,.57,.76], soft:[.05,.045,.04,.035],
  top:['#a3bbe6','#bdd5f0','#d9e9f7','#f4f8fb','#fffdf3'], base:['#a2b0e0','#b3c4ea','#ccdaf2','#ecf0fa','#fff6ea'] };
const PANEL={ stops:[.20,.38,.55,.72], soft:[.05,.045,.04,.035],
  top:['#a9c1e8','#c3d9f1','#ddebf8','#f3f9fd','#fdfeff'], base:['#a9b8e4','#bccdee','#d3e0f5','#eef4fc','#fdfeff'] };
function lut(cols,stops,soft){ const c=cols.map(hex),o=new Uint8ClampedArray(1024*3); for(let i=0;i<1024;i++){const v=i/1023;let p=c[0].slice();for(let k=0;k<stops.length;k++){const t=smooth(stops[k]-soft[k],stops[k]+soft[k],v);for(let j=0;j<3;j++)p[j]+=(c[k+1][j]-p[j])*t}o.set(p,i*3)}return o }

// lobes: [x,y,z,r,el,v,k]  (canvas-height units; el = how far it melts downward; v = light inherited from its parent; k = how much own light)
// streaks: [x,y,halfLen,halfThick,slope,v,z]
function paintMass(w,h,seed,lobes,streaks,o={}){
  tables(); const S=o.res||(w*h>6e5?2.5:2), W=Math.ceil(w/S)+2,H=Math.ceil(h/S)+2,N=W*H,u=h/S,un=(o.unit||h)/S, cov=new Float32Array(N).fill(-9),Z=new Float32Array(N).fill(-1e3),V=new Float32Array(N);
  const k=Math.max(1,Math.round(320/un)), sx=(seed*53)&255, sy=(seed*91)&255, a1=(o.warp??1)*.0125*un, a2=(o.warp??1)*.0032*un;
  const WX=new Float32Array(N),WY=new Float32Array(N);
  for(let y=0,i=0;y<H;y++){const r=((y*k+sy)&255)<<8,r2=((y*k+sy+97)&255)<<8;for(let x=0;x<W;x++,i++){const c=(x*k+sx)&255;WX[i]=NA[r|c]*a1+NB[r|c]*a2;WY[i]=NA[r2|c]*a1+NB[r2|c]*a2}}
  if(o.solid){const q=o.solid.map(v=>Math.round(v/S));for(let y=q[1];y<q[3];y++)for(let x=q[0],i=y*W+x;x<q[2];x++,i++){cov[i]=Math.min(x-q[0],q[2]-x,y-q[1],q[3]-y);Z[i]=0;V[i]=.95}}
  // the clean middle of a panel needs no work: every loop jumps over it
  const hole=o.clear?[Math.ceil(o.clear[0]/S)+4,Math.ceil(o.clear[1]/S)+4,(o.clear[2]/S|0)-4,(o.clear[3]/S|0)-4]:null, skip=(x,y)=>hole&&y>hole[1]&&y<hole[3]&&x>hole[0]&&x<hole[2]?hole[2]:x;
  const pad=a1*1.3+a2*1.2+3;
  for(const L of lobes){ const r=L[3]*u,cx=L[0]*u,cy=L[1]*u,cz=L[2]*u,el=L[4],v0=L[5],kk=L[6],ir=1/r,ie=1/(r*el),lim=(1+3/r)**2,zs=r*.85;
    const x0=Math.max(0,(cx-r-pad)|0),x1=Math.min(W-1,cx+r+pad),y0=Math.max(0,(cy-r-pad)|0),y1=Math.min(H-1,cy+r*el+pad);
    for(let y=y0;y<=y1;y++){const inH=hole&&y>hole[1]&&y<hole[3];for(let x=x0;x<=x1;x++){ if(inH&&x>hole[0]&&x<hole[2]){x=hole[2]-1;continue} const i=y*W+x, X=(x+WX[i]-cx)*ir; let Y=y+WY[i]-cy; Y*=Y>0?ie:ir; const d2=X*X+Y*Y; if(d2>lim)continue;
      const c=(1-Math.sqrt(d2))*r; if(c>cov[i])cov[i]=c;
      if(d2<1){const nz=Math.sqrt(1-d2),z=cz+zs*nz; if(z>Z[i]){Z[i]=z;V[i]=v0+kk*(X*LX+Y*LY+nz*LZ-.42)}} }} }
  // flat, slightly ragged underside
  if(o.floor)for(let y=(o.floor*u-6)|0;y<H;y++)for(let x=0,i=y*W;x<W;x++,i++){const c=o.floor*u-y+WY[i]*1.6+NS[(((y*k+sy)&255)<<8)|((x*k+sx)&255)]*un*(o.rag??.02);if(c<cov[i])cov[i]=c}
  // cast shadows: walk toward the light over the height field
  const sh=new Float32Array(N), st=[.018,.036,.06,.10,.15,.21].map(t=>{const d=t*un;return [Math.round(LX*d),Math.round(LY*d),d*.62,1/(d*.5+2)]}), sa=o.cast??.27;
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){ x=skip(x,y); const i=y*W+x; if(cov[i]<-1)continue; let m=0;const z=Z[i];for(let s=0;s<6;s++){const q=st[s],X=x+q[0],Y=y+q[1];if(X<0||Y<0||X>=W)continue;const e=(Z[Y*W+X]-z-q[2])*q[3];if(e>m)m=e}sh[i]=m>1?1:m }
  for(const L of streaks){ const cx=L[0]*u,cy=L[1]*u,hl=L[2]*u,ht=L[3]*u,sl=L[4],v=L[5],z=(L[6]??-5)*u; const ex=Math.abs(sl)*hl+ht*2+pad;
    for(let y=Math.max(0,(cy-ex)|0),y1=Math.min(H-1,cy+ex);y<=y1;y++)for(let x=Math.max(0,(cx-hl)|0),x1=Math.min(W-1,cx+hl);x<=x1;x++){const i=y*W+x,t=(x-cx)/hl,n=NS[(((y*k+sy)&255)<<8)|((x*k+sx)&255)],tp=Math.pow(Math.max(0,1-Math.abs(t)),t<0?.8:1.25),c=ht*tp*(1+n*.9)-Math.abs(y+WY[i]*.35-cy-sl*(x-cx))-n*ht*.4*tp-(1-tp)*.8;
      if(c>-3){ if(c>cov[i]){ if(cov[i]<0||z>Z[i]){V[i]=v;sh[i]=0} cov[i]=c } else if(z>Z[i]&&c>0){V[i]=v;sh[i]=0} } } }
  for(let i=0;i<N;i++)V[i]-=sh[i]*sa*(.35+V[i]);
  // mellow: soften the folds of the body into each other, leaving the sunlit crown crisp
  if(o.mellow){const[r0,y0,y1,amt]=o.mellow,r=Math.max(1,Math.round(r0*u)),B=Float32Array.from(V),T=new Float32Array(N);for(let i=0;i<N;i++)if(cov[i]<0||Z[i]<-900)B[i]=NaN;
    for(let ps=0;ps<2;ps++)for(const d of[1,W]){const n=d===1?W:H,m=d===1?H:W,e=d===1?W:1;for(let j=0;j<m;j++){let sum=0,c=0;const at=i=>B[j*e+i*d];for(let i=-r;i<n;i++){const a=i+r<n?at(i+r):NaN;if(a===a){sum+=a;c++}if(i-r-1>=0){const b=at(i-r-1);if(b===b){sum-=b;c--}}if(i>=0)T[j*e+i*d]=at(i)===at(i)?sum/Math.max(1,c):NaN}}B.set(T)}
    for(let y=0,i=0;y<H;y++){const k2=amt*smooth(y0*u,y1*u,y);for(let x=0;x<W;x++,i++)if(k2>0&&B[i]===B[i])V[i]=lerp(V[i],B[i],k2)}}
  // a calm patch for words: tones settle toward clean white, fading out softly around it
  if(o.calm){const[cx,cy,rx,ry,v]=o.calm.map((q,i)=>i<4?q*u:q);for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){const d=Math.pow(Math.abs((x-cx)/rx),3)+Math.pow(Math.abs((y-cy)/ry),3),m=1-smooth(.4,2.6,d);if(m>0)V[i]=lerp(V[i],Math.max(V[i],v),m)}}
  // carry tones one step past the outline so the edge never picks up a dark rim
  for(let g=0;g<2;g++){const lv=-900+g*200;for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){ x=skip(x,y); const i=y*W+x; if(Z[i]>-900||cov[i]<-4)continue; const a=Z[i+W]>lv?i+W:Z[i+1]>lv?i+1:Z[i-1]>lv?i-1:Z[i-W]>lv?i-W:-1; if(a>=0){V[i]=V[a];sh[i]=2+g} } for(let i=0;i<N;i++)if(sh[i]>=2){Z[i]=-800+g*300;sh[i]=0}}
  // a light 1-2-1 blur removes the stair steps of the small field; the tone cut below makes the edges crisp again
  for(const d of [1,W]){let a=V[0];for(let i=d;i<N-d;i++){ if(d===1){const b=V[i];V[i]=(a+2*b+V[i+1])*.25;a=b} else sh[i]=(V[i-d]+2*V[i]+V[i+d])*.25 } if(d===W)V.set(sh.subarray(W,N-W),W)}
  const P=o.palette||CLOUD, A=lut(P.top,P.stops,P.soft),B=lut(P.base,P.stops,P.soft), out=new Uint8ClampedArray(w*h*4), px=new Uint32Array(out.buffer), F=o.fill||[240,246,251], b0=o.base??.8,b1=o.end??.93, iS=1/S, soft=o.dissolve??1, K=Math.max(1,Math.round(k/S)), br=o.brush??1, hh=o.unit||h, q0=o.clear, white=0xfffffefd, dv=o.dissolveAt??b0-.02;
  for(let y=0;y<h;y++){ const fy=y*iS,j=fy|0,f=fy-j,ny=y/h, bt=smooth(b0-.22,b1,ny), ds=smooth(dv,b1,ny)*soft, dis=.75+ds*ds*.012*hh, r=((y*K+sy)&255)<<8, edge=Math.min(1,Math.min(y,h-1-y)/6), inC=q0&&y>=q0[1]&&y<q0[3];
    for(let x=0,p=y*w*4;x<w;x++,p+=4){ if(inC&&x>=q0[0]&&x<q0[2]){ px.fill(white,y*w+x,y*w+q0[2]); x=q0[2]-1; p=(y*w+x)*4; continue }
      const fx=x*iS,i0=fx|0,e=fx-i0,i=j*W+i0, c00=cov[i],c10=cov[i+1],c01=cov[i+W],c11=cov[i+W+1];
      if(c00<-2&&c10<-2&&c01<-2&&c11<-2){ out[p]=F[0];out[p+1]=F[1];out[p+2]=F[2]; continue }
      const c=(x*K+sx)&255, ns=NS[r|c], nb=NB[r|c]; let cv=((c00+(c10-c00)*e)*(1-f)+(c01+(c11-c01)*e)*f)*S; let a=cv/(2*dis)+.5; a=a<0?0:a>1?1:a; a=a*a*(3-2*a); if(edge<1)a*=edge; const ed=x<6?x/6:w-1-x<6?(w-1-x)/6:1; a*=ed*(1-ds*.5);
      let v=((V[i]+(V[i+1]-V[i])*e)*(1-f)+(V[i+W]+(V[i+W+1]-V[i+W])*e)*f)+(nb*.022+ns*.02)*br; v=v<0?0:v>1?1:v; const q=((v*1023)|0)*3, m=nb*.8*br;
      out[p]=A[q]+(B[q]-A[q])*bt+m; out[p+1]=A[q+1]+(B[q+1]-A[q+1])*bt+m; out[p+2]=A[q+2]+(B[q+2]-A[q+2])*bt+m; out[p+3]=a*255 } }
  return out;
}

// children of one big billow: a rim of medium caps, a few inside it, and clusters of small knobs on those. dir = the way it faces
function sprout(L,R,x,y,zz,r,v,o={}){ const fine=o.fine??1, mc=Math.round(R.range(6,10)*fine), a0=R.range(-.2,.2), dir=o.dir??-Math.PI/2, span=o.span??1.75, floor=o.floor??1e9, form=o.form;
  for(let q=0;q<mc;q++){ const inner=R()<(o.inner??.34), an=dir+(inner?R.range(-1.4,1.4):lerp(-span,span,(q+.5)/mc)+a0+R.range(-.16,.16)), dd=(inner?R.range(.25,.65):R.range(.74,.94))*r, r2=r*R.range(.24,.50)*(inner?.9:1), x2=x+Math.cos(an)*dd,y2=y+Math.sin(an)*dd; if(y2>floor)continue;
    const nz=Math.sqrt(Math.max(0,1-(dd/r)**2)), pl=v+.34*((x2-x)/r*LX+(y2-y)/r*LY+nz*LZ-.42), v2=form?lerp(pl,form(x2,y2),.35):pl, z2=zz+r*.85*nz-r2*.45+R.range(0,.12)*r;
    L.push([x2,y2,z2,r2,R.range(1.2,1.8),v2,.36]);
    if(R()<(inner?.45:.8)){ const sc=Math.round(R.range(3,7)*fine), s0=R.range(-.5,.5);
      for(let s=0;s<sc;s++){ const b=dir+s0+lerp(-1.25,1.05,sc>1?s/(sc-1):.5)+R.range(-.2,.2), r3=r2*R.range(.16,.42), d3=r2*R.range(.8,1.02), nx=Math.cos(b),nyy=Math.sin(b);
        L.push([x2+nx*d3,y2+nyy*d3,z2+r2*.35-r3*.3,r3,R.range(1.2,1.9),v2+.36*(nx*LX*.8+nyy*LY*.8-.17)+.05,.26]) } } } }
// grow the billow family. humps: [cx, base, halfWidth, height, z, lean]
function grow(R,humps,o={}){ const L=[]; let top=1,bot=0; for(const h of humps){top=Math.min(top,h[1]-h[3]);bot=Math.max(bot,h[1])}
  const form=(x,y,hc,hw)=>{const a=clamp((y-top)/(bot-top)),b=(x-hc)/hw; return clamp(.77-a*a*.44-b*.27,.06,.98)};
  for(const [cx,base,W,HH,z,lean=0] of humps){ const n=Math.max(2,Math.round(HH/W*1.7)+1);
    for(let i=0;i<n;i++){ const t=n>1?i/(n-1):0, w=W*(1.02-.34*t*t-.16*Math.sin(t*4.4))*R.range(.85,1.14), m=i===n-1?1:R()<.35?3:2;
      for(let j=0;j<m;j++){ const r=(m===1?.80:.62)*w*R.range(.85,1.15), x=cx+lean*t+(m===1?0:(j/(m-1)-.5)*2*(w-r)*1.12)+R.range(-.1,.1)*w, y=base-r*.45-(HH-r*1.45)*t+R.range(-.08,.08)*W, zz=z-t*.10+R.range(-.05,.07), v=form(x,y,cx,W*1.6);
        L.push([x,y,zz,r,1.3,v,.34]); sprout(L,R,x,y,zz,r,v,{fine:o.fine,floor:base+.01,form:(a,b)=>form(a,b,cx,W*1.6)}) } } }
  return L }

export function cloudData(w,h,seed=1,opts={}){ const R=rng(seed*7+3), A=w/h, kind=opts.kind||'tower'; let humps=[],st=[],base=.84,L; const f=opts.fine??1;
  if(kind==='tower'){ const s=Math.min(1,A/1.45), cx=A*.5+R.range(-.05,.05)*A, d=R()<.5?-1:1, H=R.range(.68,.74), lean=d*R.range(-.10,-.03)*s;
    humps=[[cx,base,.235*s,H,0,lean],[cx+d*.07*s,base,.22*s,H*.62,.05,0],[cx+d*.29*s,base,.19*s,H*R.range(.46,.60),.10,d*.03],[cx-d*.29*s,base,.17*s,H*R.range(.28,.40),.12,0],[cx+d*.50*s,base,.14*s,H*R.range(.18,.28),.16,0],[cx-d*.48*s,base,.11*s,.15,.18,0],[cx+d*.08,base,.2*s,H*.30,.2,0]]; }
  else if(kind==='bank'){ base=.80; const pk=R.range(.24,.42),p2=pk+R.range(.28,.36); for(let t=.07;t<.95;){ const e=Math.pow(Math.sin(Math.PI*clamp(t*.96+.02)),.6), g=Math.exp(-(((t-pk)/.13)**2)), g2=Math.exp(-(((t-p2)/.10)**2)), H=.09+e*(.12*R()+.44*g+.26*g2), hw=(.10+.11*e*R.range(.5,1.2)+.07*g)*Math.min(1,A/2); humps.push([A*t,base,hw,H,.14-.14*g+R.range(-.04,.05),R.range(-.03,.03)]);t+=hw/A*R.range(.85,1.35)} for(const h of humps){ h[0]=A*.5+(h[0]-A*.5)*.92; h[2]=Math.min(h[2],Math.min(h[0],A-h[0])-.07) } }   // kept clear of the sides, or the cloud looks sliced off
  else if(kind==='fair'){ base=.72; const s=Math.min(1,A/1.7); humps=[[A*.42,base,.22*s,.50,0,.03],[A*.25,base,.14*s,.22,.08,0],[A*.61,base,.16*s,.27,.08,0],[A*.76,base,.09*s,.11,.1,0]]; }
  else base=.7;
  L=grow(R,humps,{fine:f*(kind==='fair'?.7:.85)});
  if(kind!=='wisp'){ const a=Math.min(...humps.map(h=>h[0]-h[2])), b=Math.max(...humps.map(h=>h[0]+h[2]));
    for(let i=0,n=kind==='bank'?12:9;i<n;i++){const q=R(),x=lerp(a,b+.03,q),hl=R.range(.05,.19)*Math.min(1.2,A*.7);st.push([clamp(x,hl+.02,A-hl-.02),base+R.range(-.03,.045)+.02*Math.abs(q-.5),hl,R.range(.004,.012),R.range(-.05,.07),R.range(.12,.8),R()<.35?2:-2])}
    for(let i=0;i<4;i++){const x=R.range(a+.05,b-.05);st.push([x,base-R.range(.06,.2),R.range(.06,.15),R.range(.002,.0045),R.range(.03,.14),R.range(.72,.98),2])}
    }
  else { const n=11; for(let i=0;i<n;i++){const y=.18+.62*(i+R()*.9)/n,hl=A*R.range(.10,.36)*(1-Math.abs(i/n-.5)*.8);st.push([clamp(A*.5+R.range(-.30,.30)*A,hl+.02,A-hl-.02),y,hl,R.range(.006,.034),R.range(.01,.07),R.range(.5,.95),0])}
    for(let i=0;i<4;i++){const x=A*R.range(.25,.7),y=R.range(.35,.65),r=R.range(.04,.07);for(let j=0;j<6;j++)L.push([x+(j-2)*r*1.1,y+R.range(-.6,.15)*r+j*r*.06,.0,r*R.range(.5,1.2)*(1-.17*Math.abs(j-1.6)),.55,.74,.4])} }
  return paintMass(w,h,seed,L,st,{base,floor:kind==='wisp'?0:base+.012,dissolveAt:base-.09,end:kind==='wisp'?1.6:base+.05,palette:opts.palette,...opts.paint}) }
const toCanvas=(d,w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').putImageData(new ImageData(d,w,h),0,0);return c};

// Painted cumulus on a transparent canvas. opts.kind: 'tower' | 'bank' | 'wisp' | 'fair'
export function cloudCanvas(w,h,seed=1,opts={}){ w=Math.round(w);h=Math.round(h); return toCanvas(cloudData(w,h,seed,opts),w,h) }

// A cloud to set text on. Inner w x h (inset .2 pad) is clean near-white; the billows live in the pad zone around it.
// Two layers: big shaded billows behind that make the silhouette, and a sunlit front whose scalloped edge overlaps them.
export const panelName=(...a)=>'panel'+a.join('_');   // the size is in the name: if the words have moved since it was asked for, it is painted again
export const cloudPanel=(w,h,pad,seed=1,scale=1)=>toCanvas(given(panelName(w,h,pad,seed,scale),()=>panelData(w,h,pad,seed,scale)),Math.round((w+2*pad)*scale),Math.round((h+2*pad)*scale));
export function panelData(w,h,pad,seed=1,scale=1){ const R=rng(seed*13+5), TW=Math.round((w+2*pad)*scale), TH=Math.round((h+2*pad)*scale), hh=h+2*pad, L=[],st=[], P=pad, B=clamp(Math.min(w,h)*.24,P,P*2.1);
  const X0=P,Y0=P,X1=P+w,Y1=P+h, up=-Math.PI/2, ph=R()*50, env=(a,b)=>smooth(.15,.85,noise(a+ph,b*7.3+ph));
  // billow whose outermost point sits `out` pads beyond the edge
  const big=(x,y,r,z,v,dir,o={})=>{z=z-.85*r+P*.4;L.push([x,y,z,r,o.el??1.3,v,o.k??.34]);sprout(L,R,x,y,z,r,v,{dir,span:o.span??1.5,inner:o.inner??.2,fine:o.fine??1})};
  const front=(x,y,r,v,k=.2)=>L.push([x,y,P*.2+B*.5+R.range(-.1,.1)*P,r,1.05,v,k]);
  const two=w>2.8*P&&w>300, t1=w*R.range(.20,.34), t2=w*R.range(.64,.78), g1=B*1.5, g2=B*1.05;
  const crest=x=>Math.max(Math.exp(-(((x-t1)/g1)**2)),two?.74*Math.exp(-(((x-t2)/g2)**2)):0), ends=x=>Math.min(1,Math.min(x,w-x)/(B*1.3));
  // crest: one or two real towers rising out of a low, uneven shoulder line
  for(let x=B*.75;x<w-B*.6;){const c=crest(x),e=env(x/B*.55,1),r=B*(.32+.30*e+.12*c)*R.range(.85,1.15),out=P*(-.08+.16*e*ends(x)+.26*c);big(X0+x,Y0+r-out,r,-P*(.55+.2*R()),.60-.08*x/w,up,{span:1.6,k:.5,fine:.7});x+=r*R.range(.7,1.15)}
  for(const [t,g] of two?[[t1,1],[t2,.7]]:[[t1,.9]]){ const q=P*.76*g; for(const [dx,dy,r] of [[-1.15,.56,.34],[-.62,.30,.40],[.62,.36,.42],[1.2,.62,.36],[-.05,.0,.48],[.30,.12,.34]])big(X0+t+dx*Math.max(q*1.35,Math.min(w*.10,q*2.2)),Y0-q+dy*q+r*q*1.2,r*q*1.2,-P*(.5-.2*Math.abs(dx)),.66-.1*dx,up,{span:1.8,k:.42}) }
  // flanks: broad bulges, never the same size twice, tucked in at the corners
  for(const s of [-1,1])for(let y=B*.7;y<h-B*.35;){const e=env(y/B*.5,s+4),r=Math.min(B*(.45+.45*e),P*1.25)*R.range(.8,1.1),out=P*(-.04+(.16+.62*e)*smooth(.02,.55,y/h)*(1-.6*smooth(.86,1,y/h)));big(s<0?X0+r-out:X1-r+out,Y0+y,r,-P*(.6+.2*R()),(s<0?.68:.64)-.16*y/h,s<0?up-.8:up+.55,{span:1.8,k:.48,inner:.42,fine:.8});y+=r*R.range(.75,1.2)}
  // corners: large and round
  for(const [x,y,v,k] of [[X0,Y0,.84,1],[X1,Y0,.70,1],[X0,Y1,.55,1.1],[X1,Y1,.42,1.2]]){const r=B*R.range(.7,.85),q=P*.2+r*.68;big(x+(x===X0?q:-q),y+(y===Y0?q:-q),r,-P*.7,v,up+(x===X0?-.6:.6),{span:1.7})}
  // underside in cool shade
  for(let x=B*.5;x<w-B*.3;){const e=env(x/B*.6,9),r=B*(.34+.40*e)*R.range(.85,1.15),out=P*(.40+.36*e*ends(x));big(X0+x,Y1-r*1.1+out,r,-P*(.6+.25*R()),Math.min(.46,.48-.16*x/w),up,{el:1.1,span:1.9,inner:.5,fine:.7});x+=r*R.range(.75,1.2)}
  // sunlit front
  for(let x=B*.35;x<w-B*.2;){const e=env(x/B*.9,14),r=B*R.range(.22,.60);front(X0+x,Y0+r+P*(.12-.20*e),r,.96,.1);x+=r*R.range(.5,.95)}
  for(let x=B*.35;x<w-B*.35;){const e=env(x/B*.8,18),r=B*R.range(.18,.62);front(X0+x,Y1-r+P*(-.03+.48*e),r,.91,.14);if(R()<.5)front(X0+x+r*.7,Y1-r*.45+P*(-.03+.52*e),r*.42,.88,.14);x+=r*R.range(.5,.9)}
  for(let y=B*.35;y<h-B*.2;){let e=env(y/B*.8,22),r=B*R.range(.24,.56);front(X0+r+P*(.10-.24*e),Y0+y,r,.96,.1);e=env(y/B*.8,26);r=B*R.range(.24,.56);front(X1-r+P*(-.06+.30*e),Y0+y,r,.92,.14);y+=r*R.range(.45,.8)}
  for(const [x,y] of [[X0,Y0],[X1,Y0],[X0,Y1],[X1,Y1]]){const r=B*.55,q=P*.2+r*.66;front(x+(x===X0?q:-q),y+(y===Y0?q:-q),r,.92,.2)}
  const m=P*.07+7; for(const l of L){l[1]=Math.max(l[1],l[3]+m);l[0]=clamp(l[0],l[3]+m,w+2*P-l[3]-m)}
  const L2=L.map(l=>[l[0]/hh,l[1]/hh,l[2]/hh,l[3]/hh,l[4],l[5],l[6]]);
  for(let i=0,n=Math.round(5+w/130);i<n;i++){const q=R(),x=lerp(X0+B*.2,X1-B*.1,q),hl=Math.min(w*.2,P*R.range(.4,1.5));st.push([x/hh,(Y1+P*(R.range(.36,.72)-.2*Math.abs(q-.5)))/hh,hl/hh,P*R.range(.025,.075)/hh,R.range(-.015,.03),R.range(.15,.8),-2])}
  for(let i=0,n=2+w/400;i<n;i++)st.push([R.range(X0+w*.15,X1-B*.3)/hh,(Y1+P*R.range(.1,.34))/hh,P*R.range(.5,1.2)/hh,P*R.range(.012,.026)/hh,R.range(0,.05),.96,2]);
  const f=.2*P*scale,c=[(X0*scale+f)|0,(Y0*scale+f)|0,(X1*scale-f)|0,(Y1*scale-f)|0];
  return paintMass(TW,TH,seed,L2,st,{res:Math.max(2,Math.round(2*scale)),unit:B*5*scale,palette:PANEL,base:(Y1+P*.1)/hh,floor:(Y1+P*.62)/hh,rag:.03,dissolveAt:(Y1+P*.22)/hh,end:(Y1+P*.85)/hh,solid:c,clear:c,cast:.10}) }

// The cloud your name rests in: one full fair-weather cumulus. w x h is the element; the painting spills a little past it
// on every side (returned as fractions of w) so its outline is never cut. Words sit from .11w to .34w down.
const NAME={ stops:[.16,.33,.50,.69], soft:[.075,.07,.06,.05],
  top:['#a7bfe9','#c0d6f3','#d8e7f8','#eff6fc','#fffef9'], base:['#a5b1e4','#b9c6ee','#cfdaf5','#e6edfa','#fbfaff'] };
export function nameCumulus(w,h,scale=1,seed=3){ const pl=.13,pt=.055,pb=.05, ew=1+2*pl, eh=h/w+pt+pb, TW=Math.round(w*ew*scale), TH=Math.round(w*eh*scale), R=rng(seed*29+7), L=[], st=[], k=1/eh, b=h/w-.018, f=b/.482;
  const add=(x,y,r,z,v,o={})=>{x=(x+pl)*k;y=(y*f+pt)*k;r*=k;L.push([x,y,z*k,r,o.el??1.35,v,o.k??.40]);if(o.fine!==0)sprout(L,R,x,y,z*k,r,v,{dir:o.dir??-Math.PI/2,span:o.span??1.7,inner:o.inner??.3,fine:o.fine??1})};
  // crown: a leading dome left of centre, a second behind it, shoulders stepping down unevenly
  add(.600,.200,.150,-.05,.66); add(.385,.176,.160,.00,.76); add(.490,.250,.110,.03,.72,{fine:.6}); add(.215,.262,.122,.02,.74,{dir:-2.0}); add(.775,.262,.130,.01,.60,{dir:-1.2});
  // flanks, round and low
  add(.080,.352,.094,.03,.68,{dir:-2.4,span:1.5}); add(.910,.345,.102,.00,.50,{dir:-.8,span:1.5}); add(-.015,.412,.052,.0,.62,{dir:-2.3,fine:.7}); add(1.005,.408,.057,-.02,.46,{dir:-.8,fine:.7});
  // belly: a few broad soft billows rolling under into shade
  for(const[x,y,r,v,z]of[[.20,.372,.128,.60,.05],[.415,.352,.158,.64,.07],[.645,.356,.150,.54,.05],[.825,.378,.112,.44,.04]])add(x,y,r,z,v,{span:1.5,inner:.15,fine:.38,k:.46,el:1.2});
  for(const[x,y,r,v]of[[.105,.425,.060,.46],[.300,.438,.070,.44],[.520,.436,.080,.40],[.735,.440,.066,.34],[.905,.430,.056,.32]])add(x,y,r,.10,v,{span:1.5,inner:.1,fine:.42,k:.36,el:1.1});
  // a little torn mist along the base, always touching the cloud
  for(let i=0;i<8;i++){const q=(i+R())/8;st.push([(lerp(.04,.96,q)+pl)*k,(b-R.range(-.006,.020)+pt)*k,R.range(.06,.15)*k,R.range(.003,.007)*k,R.range(-.02,.03),R.range(.16,.45),i%3?-2:2])}
  const m=.012*k; for(const l of L)l[1]=Math.max(l[1],l[3]+m);
  const c=toCanvas(paintMass(TW,TH,seed,L,st,{res:Math.max(1,scale),unit:TH*.9,palette:NAME,base:(b-.075+pt)*k,floor:(b+pt)*k,rag:.018,dissolveAt:(b-.03+pt)*k,dissolve:.6,end:(b+.03+pt)*k,cast:.17,mellow:[.030,.36*k,.52*k*f+pt*k*.3,.72],calm:[(.5+pl)*k,(.232+pt)*k,.335*k,.105*k,.90]}),TW,TH);
  return {canvas:c,left:-pl,top:-pt,width:ew,height:eh} }

/* ------------------------------------------------------------------ textures shared by the sky, the climb and the horizon */
// DataTexture keeps the cloud colour under transparent texels, so billboards never get a dark fringe when filtered.
const dataTex=(d,w,h)=>{const t=new THREE.DataTexture(d,w,h,THREE.RGBAFormat);t.colorSpace=THREE.SRGBColorSpace;t.flipY=true;t.generateMipmaps=true;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=4;t.needsUpdate=true;return t};
const cache={};
export const cloudSet=k=>[['tower',900,620,1],['tower',900,620,14],['bank',1000,360,4],['bank',1000,360,3],['fair',560,340,6],['fair',560,340,12],['wisp',768,240,7]].map(([kind,w,h,s])=>[kind,Math.round(w*k),Math.round(h*k),s]);
export function cloudTextures(q=1){ const k=q>.7?1:.62; return cache[k]||(cache[k]=cloudSet(k).map(([kind,w,h,s],i)=>({tex:dataTex(new Uint8Array(given('cloud'+i,()=>cloudData(w,h,s,{kind})).buffer),w,h),aspect:w/h,kind}))) }

/* one long bank of cloud that repeats sideways: three ranks of cumulus, each standing in the soft top of the mist before it, solid below */
export function bankTexture(q=1,seed=1){ const T=cloudTextures(q), k=q>.7?1:.6, W=Math.round(2048*k), H=Math.round(900*k), c=document.createElement('canvas'), g=c.getContext('2d'), R=rng(seed*37+11); c.width=W;c.height=H;
  const cv=T.map(t=>{const d=new Uint8ClampedArray(t.tex.image.data);for(let i=0;i<d.length;i+=4){const a=d[i+3];if(a<250){const u=1-a/250;d[i]+=(240-d[i])*u;d[i+1]+=(244-d[i+1])*u;d[i+2]+=(252-d[i+2])*u}}return toCanvas(d,t.tex.image.width,t.tex.image.height)}), of=k=>T.map((t,i)=>i).filter(i=>k.includes(T[i].kind));
  const rank=(kinds,n,w0,w1,base,veil,tone)=>{ for(let i=0;i<n;i++){ const a=R.pick(of(kinds)), w=W*R.range(w0,w1), h=w/T[a].aspect, x=(i+R.range(.25,.75))/n*W, y=base*H+R.range(-.012,.02)*H, m=R()<.5?-1:1; for(const o of[-W,0,W]){ if(x+o+w/2<0||x+o-w/2>W)continue; g.save();g.translate(x+o,y);g.scale(m,1);g.drawImage(cv[a],-w/2,-h*.86,w,h);g.restore() } }
    const v=g.createLinearGradient(0,(base-veil)*H,0,(base+.02)*H); v.addColorStop(0,tone+'00');v.addColorStop(.55,tone+'b0');v.addColorStop(1,tone+'ff'); g.globalCompositeOperation='source-atop';g.fillStyle=v;g.fillRect(0,0,W,H);g.globalCompositeOperation='source-over';g.fillStyle=tone;g.fillRect(0,(base-.012)*H,W,H) };
  rank(['tower','bank'],5,.34,.42,.62,.26,'#dbe8f8'); rank(['bank','fair'],6,.22,.32,.82,.20,'#e6effb');
  const d=new Uint8Array(g.getImageData(0,0,W,H).data.buffer); for(let i=3;i<d.length;i+=4)if(!d[i]){d[i-3]=240;d[i-2]=244;d[i-1]=252}   // clear pixels are pale, not black, so edges stay clean when scaled
  const t=dataTex(d,W,H); t.wrapS=THREE.RepeatWrapping; t.needsUpdate=true; return t }

/* ------------------------------------------------------------------ sky */
export function skyDome(q=1,alt=0){
  const C=c=>({value:new THREE.Color(c)}), m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:true,
    uniforms:uniforms({uAlt:{value:alt},a0:C('#2b7fd6'),a1:C('#58aeec'),a2:C('#9cd8f4'),a3:C('#dff5ec'),a4:C('#fbf6dc'),b0:C('#5aa5e6'),b1:C('#8cc6f0'),b2:C('#bfe2f6'),b3:C('#f0f3ea'),b4:C('#fff0d2'),uCi:{value:new THREE.Color().setRGB(.96,.985,1.)},uSunC:{value:new THREE.Color(1,.6,.3)},uHalo:{value:new THREE.Color(.36,.62,1.)},uSunP:{value:new THREE.Vector4(0,0,-1,0)},uMoonP:{value:new THREE.Vector4(0,.3,-1,0)},uDayL:{value:1},uStar:{value:0},uPx:{value:.0012}}),
    vertexShader:`varying vec3 vD; void main(){vD=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); gl_Position.z=gl_Position.w*.99999;}`,
    fragmentShader:GLSL+`uniform float uAlt,uPx; uniform vec3 a0,a1,a2,a3,a4,b0,b1,b2,b3,b4,uCi,uSunC,uHalo; uniform vec4 uSunP,uMoonP; varying vec3 vD;
      vec3 ramp(float h,vec3 c0,vec3 c1,vec3 c2,vec3 c3,vec3 c4){ vec3 c=mix(c4,c3,smoothstep(-.02,.055,h)); c=mix(c,c2,smoothstep(.03,.17,h)); c=mix(c,c1,smoothstep(.11,.32,h)); return mix(c,c0,smoothstep(.26,.66,h)); }
      uniform float uDayL,uStar;
      // one layer of stars: n cells per radian, r = largest radius in css pixels
      float stars(vec2 p,float ce,float n,float sd,float th,float r){ vec2 q=p*n,i=floor(q),f=fract(q); float h=hash21(i+sd); if(h<th)return 0.; h=(h-th)/(1.-th); vec2 o=.22+.56*vec2(hash21(i+sd+3.1),hash21(i+sd+7.7)); vec2 v=(f-o)/n; v.x*=ce; v/=uPx; float R=r*(.42+.58*h*h),l=length(v);
        float tw=.72+.28*sin(uTime*(.5+1.7*hash21(i+sd+1.3))+h*60.); return (1.-smoothstep(R-.55,R+.65,l))*tw*(.45+.55*h); }
      vec3 heavens(vec3 c,vec3 d,vec2 p,float ci){
        // the low sun: a wide warm bloom, a clear disc
        float sa=distance(d,uSunP.xyz); c+=uSunC*(exp(-sa*2.6)*.42+exp(-sa*7.)*.55)*uSunP.w; c=mix(c,vec3(1.35,1.12,.72),(1.-smoothstep(.050,.054,sa))*uSunP.w);
        float hz=smoothstep(.015,.16,d.y), ma=distance(d,uMoonP.xyz);
        if(uStar>0.&&hz>0.){ float ce=sqrt(max(.05,1.-d.y*d.y)), veil=hz*uStar*(1.-ci*.7)*(1.-.85*exp(-ma*6.));
          // the river of stars: a soft band with a dark rift and drifts of finer dust
          vec3 B=vec3(-.7995,.5996,-.0360); float y=dot(d,B), x=dot(d,normalize(vec3(.42,.62,-.9))); vec2 u=vec2(x*5.,y*9.); float n1=fbm2(u*1.1+2.),n2=fbm2(u*vec2(1.7,2.1)+vec2(9.,n1*4.));
          float n3=fbm2(vec2(x*2.6+3.,y*3.+n1)), yy=y+(n3-.5)*.34+(n1-.5)*.12, band=exp(-pow(yy/(.075+.11*n1),2.)), core=exp(-pow((yy+(n2-.5)*.05)/(.022+.055*n3),2.))*smoothstep(.22,.62,n1*.6+n2*.4), rift=smoothstep(.48,.60,n2)*core;
          c+=(vec3(.07,.15,.36)*band*(.25+n1)+vec3(.27,.29,.46)*core*(.35+n2)*(1.-rift*.9))*veil*.70;
          float s=stars(p,ce,26.,1.,.80,1.75)+stars(p+.37,ce,52.,5.,.78,1.15)*.9+stars(p*1.0+.71,ce,120.,9.,mix(.80,.42,band),.72)*(.35+.8*band);
          c+=vec3(.86,.93,1.)*s*veil*1.05;
          // a few great ones, with a small cross of light
          vec2 q=p*7.5,i=floor(q); float h=hash21(i+21.); if(h>.72){ vec2 v=(fract(q)-(.25+.5*vec2(hash21(i+4.),hash21(i+8.))))/7.5; v.x*=ce; v/=uPx; float tw=.75+.25*sin(uTime*(.6+h)+h*90.),l=length(v),k=4.2+3.2*fract(h*37.); float cr=max(exp(-abs(v.x)*2.4)*exp(-abs(v.y)*2.6/k),exp(-abs(v.y)*2.4)*exp(-abs(v.x)*2.6/k)); c+=mix(vec3(.80,.92,1.),vec3(1.,.90,.74),step(.88,h))*(cr*.85+(1.-smoothstep(1.,2.1,l)))*tw*veil; } }
        if(uMoonP.w>0.){ // the moon: soft double halo, a clear painted disc with pale seas
          c+=uHalo*(exp(-ma*3.2)*.075+exp(-ma*9.)*.22+exp(-ma*30.)*.42)*uMoonP.w; float e=1.-smoothstep(.0405-uPx*.8,.0405+uPx*.8,ma);
          if(e>0.){ vec3 rx=normalize(cross(vec3(0.,1.,0.),uMoonP.xyz)); vec2 m=vec2(dot(d,rx),dot(d,cross(uMoonP.xyz,rx)))/.0405; float sea=fbm2(m*1.5+vec2(4.3,1.2)), s2=fbm2(m*3.4+8.); vec3 f=mix(vec3(1.02,1.,.87),vec3(.60,.74,.88),smoothstep(.49,.57,sea+(s2-.5)*.30)*.62); f=mix(f,vec3(1.1,1.08,.97),smoothstep(.70,.76,s2)*.5); f*=1.-.16*smoothstep(.60,1.,length(m-vec2(-.15,.15))); c=mix(c,f,e*uMoonP.w); } }
        return c; }
      void main(){ vec3 d=normalize(vD); vec2 p=vec2(atan(d.x,-d.z),d.y); float join=1.-smoothstep(2.55,3.10,abs(p.x));   // straight behind, where the picture's two ends meet, its strokes fade out
        // broad wet-brush variation: the ramp is read at a slightly wandering height, in long flat strokes
        float w=(fbm2(vec2(p.x*2.2+3.,p.y*7.))-.5)*join, s=(fbm2(vec2(p.x*5.+p.y*4.,p.y*34.-p.x*3.))-.5)*join; float h=d.y+w*.055*smoothstep(.02,.3,d.y)+s*.016*smoothstep(.0,.2,d.y);
        vec3 c=mix(ramp(h,a0,a1,a2,a3,a4),ramp(h,b0,b1,b2,b3,b4),uAlt);
        // sunlight: the blue is thinned toward warm white at upper left
        float g=max(0.,dot(d,normalize(vec3(-.62,.52,-.62)))); c=mix(c,vec3(.93,.985,.97),smoothstep(.62,1.,g)*.30*uDayL); c=mix(c,vec3(1.,.975,.88),smoothstep(.88,1.,g)*.40*uDayL);
        // cirrus: a few long thin strokes, swept up to the right
        vec2 u=vec2(p.x*.95+p.y*.32,p.y-p.x*.13+uTime*uWind*.00006); float ci=0.; if(d.y>.20&&d.y<.95){ float band=smoothstep(.50,.66,vnoise(vec2(u.x*1.5+7.,u.y*6.5+2.))); if(band>0.){ float st=vnoise(vec2(u.x*3.5+uTime*uWind*.0016,u.y*62.))*.6+vnoise(vec2(u.x*8.+4.,u.y*150.))*.4;
        ci=smoothstep(.50,.66,st)*band*smoothstep(.20,.36,d.y)*(1.-smoothstep(.72,.95,d.y)); } } ci*=join; c=mix(c,uCi,ci*.42); if(uNight>0.)c=heavens(c,d,p,ci);
        c+=(hash21(gl_FragCoord.xy)-.5)/200.;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`});
  const s=new THREE.Mesh(new THREE.SphereGeometry(900,32,20),m); s.renderOrder=20; s.frustumCulled=false; s.onBeforeRender=(r,sc,cam)=>{s.position.setFromMatrixPosition(cam.matrixWorld);s.updateMatrixWorld();s.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse,s.matrixWorld)}; return s;
}

/* ------------------------------------------------------------------ the valley beyond the garden */
// River centre line: takes over from kit streamX at z=-62 (same place, same heading) and swings wider and wider toward the hills.
const riverX=z=>{ if(z>-62)return streamX(z); const s=-62-z, A=6+s*.40*smooth(0,60,s), f=-54*.085-4.675*Math.log(1+s/55); return Math.sin(f)*A*(1-.55*smooth(330,560,s)) };
const riverW=z=>2.4+Math.max(0,-62-z)*.034;
const RIVER=`float riverX(float z){ float s=max(0.,-62.-z); return sin(-4.59-4.675*log(1.+s/55.))*(6.+s*.40*smoothstep(0.,60.,s))*(1.-.55*smoothstep(330.,560.,s)); }
  float riverD(vec2 p){ float x=riverX(p.y),g=(riverX(p.y-1.)-riverX(p.y+1.))*.5; return abs(p.x-x)/sqrt(1.+g*g); }`;
const rDist=(x,z)=>{const c=riverX(z),g=(riverX(z-1)-riverX(z+1))*.5;return Math.abs(x-c)/Math.sqrt(1+g*g)};
const ridge=(x,y)=>1-Math.abs(noise(x,y)*2-1);
function landY(x,z){ // height of everything between the garden and the blue ranges
  const s=Math.max(0,-62-z), ax=Math.abs(x), cx=clamp(x,-48,48), zc=Math.max(z,-62);
  let near=groundY(cx,zc)+(ax>48?16*(1-Math.exp(-(ax-48)/50))+(fbm(x*.03,z*.03)-.5)*9*smooth(48,90,ax):0); if(z<-60)near=lerp(near,Math.max(near,.45),smooth(-60,-65,z));
  if(z>-60)return near-(ax<48.5?.9:0);
  const d=rDist(x,z), W=16+s*.13+14*noise(z*.03,x>riverX(z)?3:8), rise=smooth(0,1,(d-W)/(46+s*.24)), amp=17+s*.105, n=fbm(x*.012+5,z*.017+3), r=ridge(x*.0085+z*.004+2,z*.0125+9);
  let far=.5+(fbm(x*.05,z*.05)-.4)*1.2+rise*amp*(.18+.75*r*r+.45*n); let h=lerp(near,far,smooth(-60,-112,z));
  const w=riverW(z); h=lerp(-.04,h,smooth(w*.9,w*1.25+4+s*.02,d)); return h-(z>-63?.7*smooth(-63,-60,z):0) }
const forest=(x,z,y)=>{const s=-62-z, d=rDist(x,z), n=fbm(x*.017+40,z*.026+12); return smooth(.40,.52,n+.20*smooth(20,70+s*.3,d)-.10+.0016*y-(d<riverW(z)+9?.5:0))};

export const NIGHT_U={mist:{value:new THREE.Color().setRGB(.68,.86,.95)},tint:[]};   // colours of the far country that parts/night.js turns with the hour
const FAR=`vec3 farAir(vec3 c,float d){ float t=1.-exp(-max(0.,d-80.)/430.); c=mix(c,c*vec3(.62,.90,1.16)+vec3(.02,.06,.15),t); c=max(vec3(0.),mix(vec3(dot(c,vec3(.3,.5,.2))),c,1.+.32*smoothstep(70.,130.,d))); c=toned(c); return aerial(c,d<90.?d:90.+(d-90.)*.055); }
  float cloudShade(vec2 p){ return smoothstep(.575,.635,fbm2(p*vec2(.0062,.0105)+vec2(uTime*uWind*.0035,3.7))); }
  float band(float a,float v,float s){ return smoothstep(a-s,a+s,v); }`;
const C=c=>({value:new THREE.Color(c)});
const VERT=`varying vec3 vN,vW; attribute float aF; varying float vF; void main(){ vF=aF; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normal; gl_Position=projectionMatrix*viewMatrix*w; }`;

// grid over (x,z) with rows zs and x spread X(z); keep(x,z) can drop cells
function grid(zs,nx,X,H,extra){ const nz=zs.length,P=new Float32Array(nx*nz*3),A=new Float32Array(nx*nz); let o=0,k=0;
  for(const z of zs){const w=X(z);for(let i=0;i<nx;i++){const u=i/(nx-1)*2-1,x=w*Math.sign(u)*(Math.abs(u)*.45+.55*u*u),y=H(x,z);P[o++]=x;P[o++]=y;P[o++]=z;A[k++]=extra?extra(x,z,y):0}}
  return {P,A} }
function field({P,A},nx,keep){ const nz=A.length/nx,I=[];
  for(let j=0;j<nz-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i,b=a+nx; if(keep&&!keep(P[a*3],P[a*3+2])&&!keep(P[a*3+3],P[a*3+5])&&!keep(P[b*3],P[b*3+2])&&!keep(P[b*3+3],P[b*3+5]))continue; I.push(a,a+1,b,a+1,b+1,b)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('aF',new THREE.BufferAttribute(A,1));g.setIndex(I);g.computeVertexNormals();return g }

// a phone's hills have fewer points: the edge of the forest floor would follow the grid in straight lines, so it is spread over its neighbours and the shader's noise draws it
function blur(A,nx){ const nz=A.length/nx, B=A.slice(), W=[1,2,3,2,1]; for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){ let s=0; for(let d=-2;d<=2;d++)s+=W[d+2]*A[j*nx+clamp(i+d,0,nx-1)]; B[j*nx+i]=s/9 } for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){ let s=0; for(let d=-2;d<=2;d++)s+=W[d+2]*B[clamp(j+d,0,nz-1)*nx+i]; A[j*nx+i]=s/9 } }
/* the points of the land, of the blue ranges and of the two snow mountains, worked out ahead when there is a helper for it (parts/ahead.js) */
const landW=q=>Math.round(190*Math.sqrt(q)), rangeW=q=>Math.round(210*Math.sqrt(q));
const PLANE={peak:q=>[430,240,Math.round(170*Math.sqrt(q)),Math.round(84*Math.sqrt(q)),PEAK[0],PEAK[1]+62,peakY],peak2:q=>[560,250,Math.round(176*Math.sqrt(q)),Math.round(76*Math.sqrt(q)),PEAK2[0]-40,PEAK2[1]+66,peak2Y]};
export function heights(what,q){
  if(what==='land'){ const zs=[4,-12,-26,-38,-48,-55]; for(let z=-60;z>-520;z-=Math.max(1.5,(1.2+(-60-z)*.022)/Math.sqrt(q)))zs.push(z); const g=grid(zs,landW(q),z=>150+Math.max(0,-z)*1.15,landY,(x,z,y)=>z>-60?0:forest(x,z,y)); if(q<.7)blur(g.A,landW(q)); return g }
  if(what==='ranges'){ const zs=[];for(let z=-425;z>-800;z-=6.5/Math.sqrt(q))zs.push(z); return grid(zs,rangeW(q),z=>-z*1.45,rangeY) }
  const [w,h,nx,nz,cx,cz,Y]=PLANE[what](q), P=new Float32Array((nx+1)*(nz+1)*3); let o=0; for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){ const x=Math.fround(i*(w/nx)-w/2)+cx,z=Math.fround(j*(h/nz)-h/2)+cz; P[o++]=x;P[o++]=Y(x,z);P[o++]=z } return {P} }
function mountain(what,q,mat){ const [w,h,nx,nz]=PLANE[what](q), g=new THREE.PlaneGeometry(w,h,nx,nz), {P}=given(what,()=>heights(what,q)); g.setAttribute('position',new THREE.BufferAttribute(P,3)); g.setAttribute('aF',new THREE.BufferAttribute(new Float32Array(P.length/3),1)); g.computeVertexNormals(); return new THREE.Mesh(g,mat) }

function land(q){ const g=field(given('land',()=>heights('land',q)),landW(q),(x,z)=>Math.abs(x)>46||z<-59.5);
  return new THREE.Mesh(g,new THREE.ShaderMaterial({ uniforms:uniforms({gHi:C('#f0f792'),gLit:C('#bfe26e'),gMid:C('#83c566'),gSh:C('#5dae78'),fLit:C('#5ba75f'),fSh:C('#2d7c70'),wLit:C('#e4f8fb'),wMid:C('#aee2f2'),wDeep:C('#7cc6e4')}), vertexShader:VERT,
    fragmentShader:GLSL+FAR+RIVER+`uniform vec3 gHi,gLit,gMid,gSh,fLit,fSh,wLit,wMid,wDeep; varying vec3 vN,vW; varying float vF;
      void main(){ vec3 n=normalize(vN); float dist=distance(vW,cameraPosition), s=max(0.,-62.-vW.z), far=1.+s*.006; vec2 p=vW.xz;
        float b=fbm2(p*.22/far)-.5, st=fbm2(p*vec2(.035,.30)/far+3.)-.5, l=dot(n,uSun)*.5+.5+b*.10+st*.10, cs=cloudShade(p);
        vec3 c=mix(gSh,gMid,band(.54,l,.03)); c=mix(c,gLit,band(.80,l,.025)*mix(.25,1.,1.-cs));
        // sunlit meadows: long flat strokes of pale yellow-green, and thin darker furrows
        float fld=fbm2(p*vec2(.011,.026)+9.); c=mix(c,gHi,band(.50,fld+st*.22,.02)*band(.72,l,.04)*(1.-cs)*.9); c=mix(c,gMid,band(.60,fbm2(p*vec2(.05,.55)/far+17.)+b*.1,.015)*.55);
        vec3 f=mix(fSh,fLit,band(.56,fbm2(vec2(p.x,p.y*.8+vW.y*1.3)*vec2(.34,.5)/far+5.)+(l-.70)*.35,.03)*(1.-cs*.7)); ${q<.7?'float e=vF*(1.-vF)*4.; c=mix(c,f,band(.55,vF+e*((vnoise(p*vec2(.13,.10))-.5)*1.1+(vnoise(p*vec2(.42,.34)+5.)-.5)*.45),.03));':'c=mix(c,f,band(.74,vF+b*.45,.05));'}
        c=mix(c,c*vec3(.68,.88,.95),cs*.55);
        float w=2.4+s*.034, d=riverD(p)+(vnoise(p*.35/far)-.5)*w*.42; float bank=1.-smoothstep(w*1.12,w*1.12+.35*far,d);
        c=mix(c,mix(vec3(.93,.95,.80),c,.25),bank*step(vW.z,-59.)); // pale sand line
        float q1=vnoise(vec2(p.x*.10,p.y*.55)/far+uTime*uWind*vec2(.03,.0)), q2=vnoise(vec2(p.x*.22,p.y*1.6)/far-uTime*uWind*vec2(.05,0.));
        vec3 wa=mix(wMid,wDeep,band(.55,q1,.03)); wa=mix(wa,wLit,band(.60,q2,.03)*.9); wa=mix(wa,wLit,smoothstep(120.,420.,dist)*.45);
        c=mix(c,wa,(1.-smoothstep(w-.12*far,w+.12*far,d))*step(vW.z,-59.));
        gl_FragColor=vec4(farAir(c,dist),1.);
        #include <colorspace_fragment>
      }`})) }

// forest canopy: clumps of crowns painted with the cloud painter in greens, set out as cutouts over the hills
const GREEN={ stops:[.22,.40,.58,.78], soft:[.05,.045,.04,.035], top:['#1f6c6c','#358868','#58a95c','#96d15c','#e0f585'], base:['#22687a','#2f7f74','#46996b','#78bf66','#c0e577'] };
export function groveAtlas(q){ const W=q>.7?256:160,H=Math.round(W*.625),out=new Uint8Array(W*4*H*2*4); for(let k=0;k<8;k++){ const R=rng(k*31+5),L=[],A=1.6,fir=k===3||k===7,pk=R.range(.3,.7);
    if(fir)for(let i=0,n=8;i<n;i++){const t=(i+.5+R.range(-.35,.35))/n,x=A*(.10+.80*t),hh=R.range(.28,.86)*(1-.35*Math.abs(t-pk)),z=R.range(0,.12); for(let j=0;j<11;j++){const u=j/10,w=(.05+.06*hh)*(1-u)+.013;for(const sd of [-1,1])L.push([x+sd*w*.55*(1-u),.92-hh*u-.02,z+u*.02,w*R.range(.85,1.12),2.4,.50-.10*t+.12*u-(sd>0?.13:0),.40])}}
    else for(let i=0,n=[9,6,11,0,7,10,5,0][k];i<n;i++){const t=(i+.5+R.range(-.35,.35))/n,x=A*(.12+.76*t),e=Math.exp(-(((t-pk)/.30)**2)),r=(.09+.10*e)*R.range(.75,1.25)*(n<7?1.25:1),y=.92-r*.6-(.05+.42*e)*R.range(.55,1.1),v=.58-.12*t;
      for(let yy=y,j=0;yy<.95;yy+=r*1.25,j++){const xx=x+(j?R.range(-.06,.06):0),rr=r*(1+j*.08),vv=v-.09*j;L.push([xx,yy,-j*.03+R.range(0,.05),rr,1.35,vv,.46]);sprout(L,R,xx,yy,-j*.03,rr,vv,{fine:.75,span:1.9})}}
    const d=paintMass(W,H,k*17+3,L,[],{res:1.6,palette:GREEN,base:.9,floor:.96,rag:.008,dissolve:0,end:1.2,cast:.32,fill:[90,170,120],warp:1.6}); const ox=(k%4)*W,oy=(k>>2)*H; for(let y=0;y<H;y++)out.set(d.subarray(y*W*4,(y+1)*W*4),((oy+y)*W*4+ox)*4) }
  return out }
function groves(q){ const R=rng(204),L=[], add=(x,z,w)=>{const y=landY(x,z); L.push([x,y,z,w,(landY(x-3,z+2)-landY(x+3,z-2))])}; const k=1/Math.sqrt(q);
  for(let z=-65;z>-510;){ const s=-62-z, X=78+(-z)*.98, w=(7.5+s*.052), dx=w*.62*k; for(let x0=-X+R()*dx;x0<X;x0+=dx*R.range(.7,1.3)){ const x=x0+R.range(-.3,.3)*dx, zz=z+R.range(-.6,.6)*w*.55, y=landY(x,zz); if(zz<-428&&rangeY(x,zz)>y-3)continue; if(R()>forest(x,zz,y)*1.1)continue; L.push([x,y,zz,w*R.range(.75,1.75),landY(x-4,zz+3)-landY(x+4,zz-3)]);
      const up=landY(x,zz-3)-landY(x,zz+3); for(let e=up>1.7?up>3.6?2:1:0;e>0;e--){const x1=x+R.range(-.6,.6)*w,z1=zz-R.range(.1,.5)*w; L.push([x1,landY(x1,z1),z1,w*R.range(.9,1.6),landY(x1-4,z1+3)-landY(x1+4,z1-3)])} } z-=w*.50*k }
  // hedgerows and riverside thickets
  for(let i=0,n=Math.round(46*q+14);i<n;i++){ const z=-78-Math.pow(R(),1.5)*330,s=-62-z,side=R()<.5?-1:1; let x=riverX(z)+side*(riverW(z)+R.range(5,30+s*.35)), zz=z; const m=3+(R()*7|0), dx=side*R.range(4,7)*(1+s*.006), dz=R.range(-2.4,1.2); for(let j=0;j<m;j++){ if(rDist(x,zz)>riverW(zz)+3.5)add(x,zz,R.range(4.5,8.5)*(1+s*.004)); x+=dx*R.range(.6,1.5);zz+=dz*R.range(.3,1.6)} }
  L.sort((a,b)=>b[2]-a[2]); const n=L.length, g=new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0]),3)); g.setIndex([0,1,2,0,2,3]); const a=new Float32Array(n*4),b=new Float32Array(n*4),e=new Float32Array(n);
  L.forEach(([x,y,z,w,sl],i)=>{const fir=noise(x*.021+60,z*.03)>.60; a.set([x,y-w*.10,z,w],i*4);e[i]=clamp((landY(x+w*.4,z)-landY(x-w*.4,z))/(w*.8),-1.1,1.1);b.set([fir&&w>7?(R()<.5?3:7):[0,1,2,4,5,6][(R()*6)|0],R()<.5?-1:1,clamp(.46+sl*.12,0,1),R()],i*4)}); g.setAttribute('aP',new THREE.InstancedBufferAttribute(a,4)); g.setAttribute('aQ',new THREE.InstancedBufferAttribute(b,4)); g.setAttribute('aE',new THREE.InstancedBufferAttribute(e,1)); g.instanceCount=n;
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({ side:THREE.DoubleSide, uniforms:uniforms({map:{value:dataTex(given('grove',()=>groveAtlas(q)),(q>.7?256:160)*4,Math.round((q>.7?256:160)*.625)*2)}}),
    vertexShader:`attribute vec4 aP,aQ; attribute float aE; varying vec2 vU; varying vec3 vW; varying vec2 vT; void main(){ vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])), u=normalize(mix(vec3(0.,1.,0.),vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]),.55));
      vec3 w=aP.xyz+r*position.x*aP.w+u*position.y*aP.w*.625; w.y+=position.x*aP.w*aE*r.x; vW=aP.xyz; float cx=mod(aQ.x,4.),cy=floor(aQ.x/4.); float ux=.5+position.x*aQ.y*.985; vU=vec2((cx+ux)/4.,1.-(cy+1.-position.y*.985-.0075)/2.); vT=aQ.zw; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
    fragmentShader:GLSL+FAR+`uniform sampler2D map; varying vec2 vU,vT; varying vec3 vW; void main(){ vec4 t=texture2D(map,vU); if(t.a<.42)discard; float cs=cloudShade(vW.xz);
      vec3 c=t.rgb; c=mix(c*vec3(.46,.74,.86),c*vec3(1.10,1.06,.92),vT.x); c*=mix(vec3(.90,.97,1.03),vec3(1.08,1.02,.92),vT.y); c=mix(c,c*vec3(.60,.84,.96),cs*.6); gl_FragColor=vec4(farAir(c,distance(vW,cameraPosition)),1.);
      #include <colorspace_fragment>
    }`})); m.frustumCulled=false; return m }

// blue ranges and the snow mountain share one painted-rock shader: lit and shaded planes, snow that hangs lower in the gullies
const PEAK=[-86,-640], PH=172;
let SPURS; function spurs(){ if(SPURS)return SPURS; const R=rng(61),S=[]; const run=(x,y,h,a,len,drop,lv)=>{ let n=lv?3:5; for(let i=0;i<n;i++){ const L=len/n*R.range(.8,1.2), nx=x+Math.cos(a)*L, ny=y+Math.sin(a)*L, nh=h-drop/n*R.range(.7,1.3)*(1+.25*(i===0&&!lv)); S.push([x,y,h,nx,ny,nh,lv]); if(lv<2&&(i>0||lv)) for(const sd of [-1,1]) if(R()<.8) run(nx,ny,nh-2,a+sd*R.range(.55,1.0),len*R.range(.26,.42),drop*R.range(.30,.46),lv+1); a+=R.range(-.28,.28); x=nx;y=ny;h=nh } };
  for(const a of [.18,.95,1.62,2.28,2.98,4.1,5.4]) run(0,0,PH,a+R.range(-.1,.1),R.range(215,265),PH*R.range(.95,1.1),0);
  run(62,-14,PH*.72,.35,150,90,1); S.push([0,0,PH,62,-14,PH*.72,0]); run(-74,-10,PH*.60,2.6,140,80,1); S.push([0,0,PH,-74,-10,PH*.60,0]); return SPURS=S }
// height of a mountain at (X,Z) from its summit: the highest of all its spurs. a,b: how steep the side spurs and the main ones fall; c: how they flare at the foot
const spursOf=S=>S.nums||(S.nums=Float64Array.from(S.flatMap(s=>{const x=s[3]-s[0],y=s[4]-s[1];return [s[0],s[1],s[2],x,y,x*x+y*y,s[5]-s[2],s[6]]})));
function crest(S,X,Z,k2,k1,k0,c){ const F=spursOf(S); let m=-99; for(let i=0,n=F.length;i<n;i+=8){ const px=X-F[i],py=Z-F[i+1],ax=F[i+3],ay=F[i+4]; let t=(px*ax+py*ay)/F[i+5]; t=t<0?0:t>1?1:t; const dx=px-ax*t,dy=py-ay*t,q=dx*dx+dy*dy,d=Math.sqrt(q),l=F[i+7],h=F[i+2]+F[i+6]*t-d*(l===2?k2:l?k1:k0)+(d<260?q*c:0); if(h>m)m=h } return m }
function peakY(x,z){ const S=spurs(), wx=(fbm(x*.035+3,z*.035)-.5)*20,wz=(fbm(x*.035+30,z*.035+8)-.5)*20; const X=x-PEAK[0]+wx,Z=z-PEAK[1]+wz; const m=crest(S,X,Z,1.5,1.36,1.2,.0022); return m+(fbm(x*.11,z*.11)-.5)*5 }
const rangeY=(x,z)=>{ const t=smooth(-430,-520,z), b=smooth(-560,-760,z), r=ridge(x*.0062+1.35,z*.0078+1), r2=ridge(x*.017+9,z*.019+4), r3=ridge(x*.041,z*.045); const h=(14+30*b)+(34+58*b)*(r*r*.8+.32*r2*r+.10*r3); return -6+t*(h>62?62+(h-62)*.45:h) };
const ROCK=`varying vec3 vN,vW; varying float vF; uniform vec3 rHi,rLit,rMid,rSh,sHi,sLit,sMid,sSh; uniform float uSnow,uAir; uniform vec3 uMist;
  void main(){ vec3 n=normalize(vN); float dist=distance(vW,cameraPosition), a=fbm2(vec2(vW.x*.10-vW.y*.05,vW.y*.16+vW.z*.05))-.5, b=fbm2(vec2(vW.x*.30+vW.z*.2,vW.y*.09))-.5, l=dot(n,normalize(uSun*vec3(1.75,.72,.45)))*.5+.5+a*.10+b*.09;
    vec3 c=mix(rSh,rMid,band(.50,l,.02)); c=mix(c,rLit,band(.68,l,.02)); c=mix(c,rHi,band(.84,l,.02));
    vec3 s=mix(sSh,sMid,band(.50,l,.02)); s=mix(s,sLit,band(.63,l,.018)); s=mix(s,sHi,band(.76,l,.018));
    s=mix(toned(s),farAir(s,dist*uAir),.42); s*=1.+uKey.w*1.15*(smoothstep(-.2,.6,dot(n,normalize(uKey.xyz*vec3(1.6,1.,.25)+vec3(0.,.3,.45))))-.35); c=farAir(c,dist*uAir); float line=vW.y-uSnow+a*46.+b*34.+(n.y-.62)*44.; c=mix(c,s,band(0.,line,2.2));
    c=mix(c,uMist,(1.-smoothstep(2.,60.,vW.y+a*18.))*.72);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
  }`;
const rockMat=(snow,air)=>new THREE.ShaderMaterial({uniforms:uniforms({rHi:C('#cfe6e4'),rLit:C('#9cc6dc'),rMid:C('#6fa3d3'),rSh:C('#4f82c0'),sHi:C('#fffaf0'),sLit:C('#f0f6fb'),sMid:C('#a9c6ee'),sSh:C('#7299d8'),uSnow:{value:snow},uAir:{value:air},uMist:NIGHT_U.mist}),vertexShader:VERT,fragmentShader:GLSL+FAR+ROCK});
function ranges(q){ return new THREE.Mesh(field(given('ranges',()=>heights('ranges',q)),rangeW(q)),rockMat(74,.8)) }
const peak=q=>mountain('peak',q,rockMat(66,.35));
// its sibling, further off and lower: a steep horn with a long broken shoulder falling toward its bigger sister. Same rock and snow, paler with distance
const PEAK2=[232,-800], PH2=197;
let SPURS2; function spurs2(){ if(SPURS2)return SPURS2; const R=rng(148),S=[]; const run=(x,y,h,a,len,drop,lv)=>{ const n=lv?3:5; for(let i=0;i<n;i++){ const L=len/n*R.range(.8,1.2), nx=x+Math.cos(a)*L, ny=y+Math.sin(a)*L, nh=h-drop/n*R.range(.65,1.35); S.push([x,y,h,nx,ny,nh,lv]); if(lv<2&&(i>0||lv)) for(const sd of [-1,1]) if(R()<.85) run(nx,ny,nh-2,a+sd*R.range(.5,.95),len*R.range(.28,.44),drop*R.range(.30,.46),lv+1); a+=R.range(-.26,.26); x=nx;y=ny;h=nh } };
  const link=(a,b)=>S.push([...a,...b,0]), top=[0,0,PH2], nick=[34,6,PH2*.775], mid=[58,2,PH2*.835], sad=[104,-6,PH2*.60], low=[136,0,PH2*.655]; link(top,nick);link(nick,mid);link(mid,sad);link(sad,low);
  for(const a of [1.05,1.75,2.45,3.05,4.6]) run(0,0,PH2,a,R.range(225,275),PH2*R.range(.98,1.12),0);
  run(58,2,PH2*.835,1.25,200,PH2*.86,0); run(58,2,PH2*.835,.62,190,PH2*.8,1); run(136,0,PH2*.655,.12,210,PH2*.62,0); run(136,0,PH2*.655,1.15,170,PH2*.62,1); return SPURS2=S }
function peak2Y(x,z){ const S=spurs2(), wx=(fbm(x*.030+13,z*.030+4)-.5)*24,wz=(fbm(x*.030+50,z*.030+18)-.5)*24; const X=PEAK2[0]-x+wx,Z=z-PEAK2[1]+wz; const m=crest(S,X,Z,1.45,1.32,1.28,.0021); return m+(fbm(x*.10+7,z*.10)-.5)*6+((ridge(X*.026+Z*.016+2,Z*.013)-.6)*25+(ridge(X*.060-Z*.02+7,Z*.024+3)-.5)*11)*smooth(PH2+6,PH2*.84,m) }
const peak2=q=>mountain('peak2',q,rockMat(98,1.5));

// painted clouds standing on the horizon, and low mist lying along the foot of the ranges
function skyline(q){ const T=cloudTextures(q), G=new THREE.Group(), pl=new THREE.PlaneGeometry(1,1); pl.translate(0,.5,0);
  const put=(k,x,y,z,w,o={})=>{ const t=T[k], m=new THREE.Mesh(pl,new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:uniforms({map:{value:t.tex},uTint:C(o.tint||'#cfe8f6'),uMix:{value:o.mix??.2},uA:{value:o.a??1},uFlip:{value:o.flip?-1:1},uSp:{value:o.sp??.06}}),
      vertexShader:`varying vec2 vU; uniform float uFlip,uTime,uWind,uSp; void main(){ vU=vec2(.5+(uv.x-.5)*uFlip,uv.y); vec4 w=modelMatrix*vec4(position,1.); w.x+=sin(uTime*uWind*.004+w.z)*uSp*100.; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader:GLSL+`varying vec2 vU; uniform sampler2D map; uniform vec3 uTint; uniform float uMix,uA; void main(){ vec4 t=texture2D(map,vU); vec3 c=mix(cloudHour(t.rgb,0.),mix(uTint,uHaze,uClW*.8),clamp(uMix+(1.-smoothstep(.12,.75,vU.y))*uMix*1.3,0.,1.)); gl_FragColor=vec4(c,t.a*uA);
        #include <colorspace_fragment>
      }`})); m.position.set(x,y,z); m.scale.set(w,w/t.aspect*(o.sy||1),1); m.renderOrder=o.order??-50+(z+900)*.01; G.add(m) };
  put(3,-640,-40,-870,980,{mix:.24,flip:1}); put(2,520,-112,-868,1050,{mix:.24});
  put(1,-430,-78,-858,400,{mix:.16}); put(4,-250,150,-856,140,{mix:.12}); put(5,560,120,-854,250,{mix:.12}); put(4,140,112,-790,72,{mix:.20,sp:.10}); put(4,352,150,-792,58,{mix:.24,flip:1,sp:.10}); put(5,330,104,-786,96,{mix:.22,flip:1,sp:.10}); put(6,262,64,-700,190,{mix:.35,a:.6,sy:.34,tint:'#e6f5f8',sp:.12});
  put(6,-60,2,-505,460,{mix:.45,a:.55,order:5,sy:.28,tint:'#e6f5f8'}); put(6,250,4,-540,420,{mix:.45,a:.5,order:4,sy:.3,flip:1,tint:'#e6f5f8'}); put(6,-330,8,-530,420,{mix:.45,a:.5,order:4,sy:.3,tint:'#e6f5f8'});
  return G }

export function distance(q=1){ const g=new THREE.Group(), pk=peak(q), pk2=peak2(q), sl=skyline(q); g.add(land(q),groves(q),ranges(q),pk2,pk,sl); g.userData.slide=x=>{pk.position.x=x;pk2.position.x=lerp(-86,0,clamp(-x/14))}; return g }   // slide: moves the snow mountains sideways; on tall screens they stand closer together
export function demo(q=1){ const g=new THREE.Group(); g.add(skyDome(q),distance(q),standIn()); return g }
// demo only: a plain stand-in for the garden terrain, to check the seam
function standIn(){ const zs=[];for(let z=24;z>=-64;z-=1)zs.push(z); const g=field(grid(zs,140,()=>48,groundY),140); return new THREE.Mesh(g,new THREE.ShaderMaterial({uniforms:uniforms({}),vertexShader:VERT,fragmentShader:GLSL+`varying vec3 vN,vW; void main(){vec3 c=mix(vec3(.12,.42,.27),vec3(.55,.78,.24),smoothstep(.6,.9,dot(normalize(vN),uSun)*.5+.5)); if(vW.y<0.)c=vec3(.42,.76,.88); gl_FragColor=vec4(aerial(c,distance(vW,cameraPosition)),1.);
  #include <colorspace_fragment>
}`})) }
