// Trees for the pond scene: modelled trunks and boughs + foliage made of thousands of painted leaf-spray cards.
// Every leaf is one flat gouache tone. The tone comes from where the card sits in its clump and in the crown, never from the card itself.
import { given } from './ahead.js'; import { THREE, PAL, rng, noise, clamp, lerp, smooth, uniforms, GLSL, painted, merge, canvasTex } from '../kit.js';
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z), TAU = Math.PI*2, UP = V(0,1,0);
const cache = new Map(), once = (k,f) => { if(!cache.has(k)) cache.set(k,f()); return cache.get(k) };

// ---------------------------------------------------------------- leaf atlas
// 4x4 tiles, one species per row. R = leaf tone (128 neutral), G = marks inside a leaf (vein, petal), B = twig, A = cutout.
// Tile space: x -.5...5, y -.5 (twig base) .. .5 (tip).
function atlas(q){ return once('atlas', () => { const d=given('atlas',()=>leafAtlas(q<.75?1024:2048)), S=Math.sqrt(d.length/4), t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat); t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.anisotropy=4; t.needsUpdate=true; return t }) }
export function leafAtlas(S){
  const T = S/4, mk = () => { const c=globalThis.document?document.createElement('canvas'):new OffscreenCanvas(S,S); c.width=c.height=S; return c.getContext('2d',{willReadFrequently:true}) };
  const col = mk(), alp = mk(); col.fillStyle='rgb(118,128,0)'; col.fillRect(0,0,S,S);
  let r;
  const both = f => { f(col); f(alp) };
  // one leaf: a pointed oval from (x,y) along angle a. t = tone 0..1
  const leaf = (x,y,a,L,w,t,vein=1,twist=0) => { both(g => { g.save(); g.translate(x,y); g.rotate(a); g.beginPath(); g.moveTo(0,0);
      g.bezierCurveTo(L*.22,-w*.75, L*.66,-w*.68+twist, L,twist); g.bezierCurveTo(L*.6,w*.62+twist, L*.2,w*.7, 0,0); g.closePath();
      if(g===col){ const c=(t*255)|0; g.fillStyle=g.strokeStyle=`rgb(${c},128,0)`; g.lineWidth=.022; g.lineJoin='round'; g.stroke(); g.fill();
        if(vein){ g.beginPath(); g.moveTo(0,0); g.quadraticCurveTo(L*.5,-w*.1,L*.98,twist); g.bezierCurveTo(L*.6,w*.62+twist,L*.2,w*.7,0,0); g.fillStyle=`rgb(${c},84,0)`; g.fill() } }
      else { g.fillStyle='#fff'; g.fill() } g.restore() }) };
  const twig = (pts,w) => both(g => { g.beginPath(); g.moveTo(...pts[0]); g.quadraticCurveTo(...pts[1],...pts[2]); g.lineCap='round'; g.lineWidth=w; g.strokeStyle=g===col?'rgb(100,128,255)':'#fff'; g.stroke() });
  const tone = () => { const u=r(); return u<.10?r.range(.82,.97):u<.22?r.range(.10,.24):r.range(.43,.57) };
  const tile = (i,j,seed,f) => { r=rng(seed); both(g => { g.save(); g.beginPath(); g.rect(i*T,j*T,T,T); g.clip(); g.translate((i+.5)*T,(j+.5)*T); g.scale(T*.96,T*.96) }); f(i); both(g=>g.restore()) };
  // row 0: broadleaf spray, a forked twig carrying flat fans of leaves
  for(let i=0;i<4;i++) tile(i,0,11+i*7,() => { const tips=[], n=5+(i&1); for(let k=0;k<n;k++){ const u=k/(n-1), s=k&1?1:-1, y=-.26+u*.42, a=Math.PI/2-s*lerp(1.15,.35,u)+r.range(-.15,.15), L=lerp(.23,.17,u)*r.range(.85,1.15); const ex=Math.cos(a)*L,ey=y+Math.sin(a)*L;  tips.push([ex,ey,a]); tips.push([ex*.45,y+(ey-y)*.45,a+s*.5]) }
    tips.push([0,.2,Math.PI/2],[r.range(-.06,.06),.08,Math.PI/2],[0,-.05,Math.PI/2]);
    tips.sort((a,b)=>a[1]-b[1]); for(const [x,y,a] of tips){ const m=4+(r()*3|0); for(let k=0;k<m;k++){ const b=a+(k-(m-1)/2)*.52+r.range(-.2,.2), L=r.range(.125,.19); leaf(x+r.range(-.02,.02),y+r.range(-.02,.02),b,L,L*r.range(.42,.56),tone(),1,r.range(-.02,.02)) } }
    for(let k=0;k<4;k++){ const a=r()*TAU; leaf(Math.cos(a)*.38,Math.sin(a)*.36,a+r.range(-1,1),.08,.04,tone()) } });
  // row 1: full leaf dab, dense heart and ragged rim: the big calm masses
  for(let i=0;i<4;i++) tile(i,1,51+i*5,() => { const L=[]; for(let k=0;k<74;k++){ const a=r()*TAU, d=Math.sqrt(r())*(.33+.07*Math.sin(a*3+i)+.04*Math.sin(a*5+i*2)); L.push([Math.cos(a)*d*1.06,Math.sin(a)*d*.88,a+r.range(-.9,.9),d]) }
    L.sort((a,b)=>a[3]-b[3]); for(const [x,y,a,d] of L){ const s=r.range(.10,.155)*(d>.28?.92:1); leaf(x-Math.cos(a)*s*.4,y-Math.sin(a)*s*.4,a,s,s*r.range(.46,.62),tone(),1,r.range(-.015,.015)) } });
  // row 2: cherry blossom, five notched petals each, packed along a short fork
  const flower = (x,y,R,t) => { const a0=r()*TAU, sq=r.range(.72,1), tilt=r()*TAU; both(g => { g.save(); g.translate(x,y); g.rotate(tilt); g.scale(1,sq);
      for(let k=0;k<5;k++){ const a=a0+k*TAU/5; g.save(); g.rotate(a); g.beginPath(); g.moveTo(0,0); g.bezierCurveTo(R*.30,-R*.50,R*.92,-R*.66,R,-R*.18); g.lineTo(R*.80,0); g.lineTo(R,R*.18); g.bezierCurveTo(R*.92,R*.66,R*.30,R*.50,0,0); g.closePath();
        if(g===col){ const c=clamp(t*255+(k-2)*13,0,255)|0; g.fillStyle=g.strokeStyle=`rgb(${c},128,0)`; g.lineWidth=.012; g.stroke(); g.fill() } else { g.fillStyle='#fff'; g.fill() } g.restore() }
      if(g===col){ g.fillStyle=`rgb(${(t*255)|0},40,0)`; for(let k=0;k<5;k++){ const a=a0+k*TAU/5; g.save(); g.rotate(a); g.beginPath(); g.ellipse(R*.26,0,R*.24,R*.07,0,0,TAU); g.fill(); g.restore() } g.beginPath(); g.arc(0,0,R*.15,0,TAU); g.fill() } g.restore() }) };
  for(let i=0;i<4;i++) tile(i,2,91+i*3,() => { twig([[0,-.36],[r.range(-.08,.08),-.1],[r.range(-.06,.06),.2]],.010); const P=[]; for(let k=0;k<3;k++){ const s=k&1?1:-1,y=-.2+k*.16; twig([[0,y],[s*.08,y+.03],[s*r.range(.10,.17),y+r.range(.08,.14)]],.009) }
    for(let k=0;k<44;k++){ const u=r(), w=.31*Math.sqrt(Math.sin(Math.PI*clamp(u*.86+.1))), g=(r()+r()-1); P.push([g*w*1.25,-.40+u*.80+r.range(-.03,.03),Math.abs(g)]) }
    P.sort((a,b)=>b[2]-a[2]); for(const [x,y,g] of P) flower(clamp(x,-.42,.42),clamp(y,-.42,.42),r.range(.056,.08)*(1-g*.2),tone()) });
  // row 3: cedar fronds (0,1) and bamboo (2,3)
  for(let i=0;i<2;i++) tile(i,3,131+i,() => { const n=26; for(let k=0;k<n;k++){ const u=k/(n-1), s=k&1?1:-1, y=-.46+u*.74, L=lerp(.36,.13,Math.pow(u,.8))*(u<.12?.7:1)*r.range(.72,1.16), a=Math.PI/2-s*lerp(1.18,.45,u)+r.range(-.12,.12), t=tone();
      for(let j=0;j<7;j++){ const v=(j+.3)/7, x=Math.cos(a)*L*v, yy=y+Math.sin(a)*L*v; for(const d of [-1,1]) leaf(x,yy,a+d*r.range(.45,.75),r.range(.055,.085)*(1.2-v*.5),.022,clamp(t+r.range(-.05,.05)),0) } leaf(0,y,a,L*1.12,.040,t,0) }
    leaf(0,.22,Math.PI/2,.24,.05,.5,0) });
  for(let i=2;i<4;i++) tile(i,3,151+i,() => { twig([[0,-.48],[.03,-.2],[r.range(-.1,.1),.05]],.010); for(let k=0;k<9;k++){ const u=k/8, y=-.36+u*.42, a=Math.PI/2+(k&1?1:-1)*lerp(1.25,.12,u)+r.range(-.2,.2), L=r.range(.28,.40); leaf(r.range(-.01,.01),y,a,Math.min(L,.44/Math.max(Math.abs(Math.cos(a)),.3)),.062,tone(),1,r.range(-.05,.05)) } });
  const a=col.getImageData(0,0,S,S), b=alp.getImageData(0,0,S,S).data, d=new Uint8Array(a.data.buffer); for(let i=3;i<d.length;i+=4) d[i]=b[i];
  return d;
}
export const _atlas = atlas, _made = cache;   // used only by the study sheet

// ---------------------------------------------------------------- foliage material
const hex = c => new THREE.Color(c), mixc = (a,b,t) => '#'+hex(a).lerp(hex(b),t).getHexString();
function leafMat(q,name,o){ return once('mat'+name, () => new THREE.ShaderMaterial({ side:THREE.DoubleSide, alphaToCoverage:true,
  // coverage gives soft leaf edges; this blend keeps the canvas alpha at 1 so nothing shows through them
  blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.ZeroFactor, blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor,
  uniforms:uniforms({ tA:{value:atlas(q)}, uTex:{value:atlas(q).image.width}, uP:{value:o.pal.map(hex)}, uF:{value:(o.flower||o.pal).map(hex)}, uTwig:{value:hex(o.twig||PAL.barkShade)}, uStep:{value:new THREE.Vector4(...(o.step||[.20,.38,.56,.80]))}, uLeaf:{value:o.leaf??.34}, uVein:{value:o.vein??.10}, uVar:{value:o.vary??.05} }),
  vertexShader:GLSL+`attribute vec4 iPos,iAxis,iN,iM; uniform float uVar; varying vec2 vUv; varying vec3 vT,vP,vNn,vL; varying float vD,vNz;
    void main(){ float tile=iAxis.w, ph=iM.x; mat3 M=mat3(modelMatrix); float sc=length(modelMatrix[1].xyz);
      vec3 w=(modelMatrix*vec4(iPos.xyz,1.)).xyz; vec3 N=normalize(M*iN.xyz), A=normalize(M*iAxis.xyz);
      float g=.6+.4*sin(uTime*.31+w.x*.12); vec3 sw=vec3(sin(uTime*.95+ph+w.x*.25),.35*sin(uTime*1.3+ph*1.7),.6*cos(uTime*.8+ph)); w+=sw*iM.w*uWind*g*sc;
      vec4 cc=projectionMatrix*viewMatrix*vec4(w,1.); vec2 mg=iPos.w*sc*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      if(abs(cc.x)>cc.w+mg.x||abs(cc.y)>cc.w+mg.y){ vUv=vec2(0.); vT=vP=vNn=vL=vec3(0.); vD=vNz=0.; gl_Position=vec4(0.,0.,9.,1.); return; }   // a leaf outside the picture stops here
      vec3 toC=cameraPosition-w; float dist=length(toC); toC/=dist;
      vec3 h=vec3(hash21(iPos.xy),hash21(iPos.yz),hash21(iPos.zx))-.5;
      vec3 F=normalize(toC+N*.42+h*.55); vec3 a=A-F*dot(A,F)+h*.12; a=normalize(a); vec3 R=cross(a,F);
      float fl=sin(uTime*2.4+ph*3.+h.x*40.)*.055*uWind*g; vec2 p=position.xy; p=vec2(p.x*cos(fl)-p.y*sin(fl),p.x*sin(fl)+p.y*cos(fl));
      vec3 off=(R*p.x+a*p.y)*iPos.w*sc*smoothstep(.5,1.6,dist); w+=off; vNz=vnoise(w.xy*1.7+w.z)-.5; vD=dist;
      float tree=hash21(floor(modelMatrix[3].xz*3.)+.5)-.5;
      float l=dot(N,uSun)*.5+.5; vT=vec3(l*mix(.40,1.,iN.w)+iM.y+dot(normalize(off+1e-5),uSun)*.05+tree*uVar, iM.z, tree);
      vP=w; vNn=N; vL=lamps(w,N); vUv=(vec2(mod(tile,4.),floor(tile/4.))+position.xy+.5)*.25; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
  fragmentShader:GLSL+`uniform sampler2D tA; uniform float uTex,uLeaf,uVein; uniform vec3 uP[5],uF[5],uTwig; uniform vec4 uStep; varying vec2 vUv; varying vec3 vT,vP,vNn,vL; varying float vD,vNz;
    vec3 ramp(vec3 p[5],float l,float s){ vec3 c=mix(p[0],p[1],smoothstep(uStep.x-s,uStep.x+s,l)); c=mix(c,p[2],smoothstep(uStep.y-s,uStep.y+s,l)); c=mix(c,p[3],smoothstep(uStep.z-s,uStep.z+s,l)); return mix(c,p[4],smoothstep(uStep.w-s,uStep.w+s,l)); }
    void main(){ vec2 px=vUv*uTex; vec2 dx=dFdx(px),dy=dFdy(px); float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
      vec4 t=texture2D(tA,vUv); float a=t.a*(1.+lod*.22); a=(a-.5)/max(fwidth(a),.02)+.5; if(a<.25)discard;
      float n=vNz; float l=vT.x+(t.r-.5)*uLeaf+(t.g-.5)*uVein+n*.10; float s=.022+min(lod*.012,.05);
      vec3 c=vT.y>.5?ramp(uF,l,s):ramp(uP,l,s); c*=1.+n*.07; c=mix(c,c*vec3(1.07,1.0,.88),clamp(vT.z,0.,.5)); c=mix(c,c*vec3(.92,1.0,1.08),clamp(-vT.z,0.,.5));
      c=mix(c,uTwig,smoothstep(.35,.65,t.b));
      gl_FragColor=vec4(aerial(softlight(shady(c,.20+l*.72),normalize(vNn),vL),vD),clamp(a,0.,1.));
      #include <colorspace_fragment>
    }` })) }
const GREEN = [PAL.leafDeep,PAL.leafShade,PAL.leafMid,PAL.leafLit,PAL.leafHi];
const LUM = [mixc(PAL.leafShade,PAL.skyMid,.12),mixc(PAL.leafShade,PAL.leafMid,.5),mixc(PAL.leafMid,PAL.leafLit,.45),mixc(PAL.leafLit,PAL.leafHi,.45),mixc(PAL.leafHi,'#ffffff',.25)];
const PINK = [mixc(PAL.sakuraShade,'#8d78b4',.35),PAL.sakuraShade,PAL.sakuraMid,PAL.sakuraLit,PAL.sakuraHi];
const FIR = ['#1d5560','#27706a','#3f8f68','#7dba68','#c0dd84'];

// ---------------------------------------------------------------- skeleton: limbs grow to clump centres, thickness follows what each limb carries
class Skeleton {
  constructor(){ this.n=[]; this.paths=[] }
  path(par,pts,seed,wob=.06,ease=0){ // adds smooth nodes through pts (Vector3[]), starting at node par (or -1)
    let q=pts; if(par>=0){ const a=this.n[par], d=a.p.clone().sub(this.n[Math.max(0,a.par)].p); q=[a.p]; if(ease&&d.lengthSq()>0)q.push(a.p.clone().addScaledVector(d.normalize(),ease).lerp(a.p.clone().addScaledVector(pts[0].clone().sub(a.p).normalize(),ease),.38)); q.push(...pts) }
    const c=new THREE.CatmullRomCurve3(q,false,'centripetal'), L=c.getLength(), k=Math.max(3,Math.round(L/(par<0||ease?.26:.40))), ids=par<0?[]:[par]; let last=par;
    for(let i=par<0?0:1;i<=k;i++){ const p=c.getPointAt(i/k), w=wob*Math.min(1,i/2)*(i===k?0:1)*L*.35; p.x+=(noise(i*.9+seed,3.3)-.5)*w; p.y+=(noise(i*.9+seed,7.7)-.5)*w; p.z+=(noise(i*.9+seed,11.1)-.5)*w;
      const len=last<0?0:this.n[last].len+p.distanceTo(this.n[last].p); this.n.push({p,par:last,len,w:0,r:0,kids:0}); if(last>=0)this.n[last].kids++; last=this.n.length-1; ids.push(last) }
    this.paths.push(ids); return last }
  // join a target to the cheapest place on the tree (short twig + short walk to the root)
  reach(T,seed,o){ let b=0,bc=1e9; for(let i=o.from;i<this.n.length;i++){ const a=this.n[i], d=a.p.distanceTo(T), up=Math.max(0,a.p.y-T.y); const c=d+a.len*(o.bf??.35)+up*(o.up??.5); if(c<bc&&!a.root){bc=c;b=i} }
    const a=this.n[b], pp=a.par>=0?this.n[a.par].p:a.p.clone().add(V(0,-1,0)), dir=a.p.clone().sub(pp).normalize(), d=a.p.distanceTo(T); const m=a.p.clone().lerp(T,.42).addScaledVector(dir,d*.20).add(V(0,d*(o.arch??.06),0));
    return this.path(b,[m,T],seed,o.wob??.16) }
  near(x,y,z){ const t=V(x,y,z); let b=0,d=1e9; this.n.forEach((a,i)=>{ const e=a.p.distanceTo(t); if(e<d){d=e;b=i} }); return b }
  thick(R,tip,k=2.2){ for(let i=this.n.length-1;i>=0;i--){ const a=this.n[i]; if(!a.kids)a.w=1; if(a.par>=0)this.n[a.par].w+=a.w } const W=this.n[0].w; for(const a of this.n){ a.r=tip+(R-tip)*Math.pow(a.w/W,1/k) } const t=this.paths[0]; for(let j=0;j<9;j++)for(let i=1;i<t.length-1;i++)this.n[t[i]].r=(this.n[t[i-1]].r+this.n[t[i]].r+this.n[t[i+1]].r)/3; // ease the trunk through its forks
    for(const [p,B] of this.rt||[]) p.forEach((id,i)=>{ if(i)this.n[id].r=lerp(B*.55,B*.08,i/(p.length-1)) }) }
  tubes(o){ const P=[],N=[],C=[], T=V(), S=V(), B=V();
    for(const ids of this.paths){ const n=ids.length, trunk=ids===this.paths[0], r0=this.n[ids[Math.min(1,n-1)]].r; const sides=trunk?o.sides:r0>.16?8:r0>.07?6:r0>.03?4:3; const step=!trunk&&r0<.05&&n>5?2:1;
      const keep=ids.filter((_,i)=>i%step===0||i===n-1), rings=[]; S.set(.13,0,-1).normalize();
      keep.forEach((id,i)=>{ const p=this.n[id].p, a=this.n[keep[Math.max(0,i-1)]].p, b=this.n[keep[Math.min(keep.length-1,i+1)]].p; T.copy(b).sub(a).normalize(); S.addScaledVector(T,-S.dot(T)); if(S.lengthSq()<.01)S.set(1,0,0).addScaledVector(T,-T.x); S.normalize(); B.crossVectors(T,S);
        let r=(!trunk&&i<3)?Math.min(this.n[keep[0]].r*.82,this.n[keep[Math.max(1,i)]].r*[1.2,1.22,1.1][i]):this.n[id].r; if(i===keep.length-1&&!this.n[id].kids)r*=.12; const ring=[];
        for(let s=0;s<sides;s++){ const an=s/sides*TAU; let rr=r; if(r>.1){ rr*=1+(noise(an*2.2+id*.02+50,p.y*.8+9)-.5)*.30*o.knob; if(trunk){ const f=Math.exp(-p.y/o.flareH); rr*=1+o.flare*f*(.55+.75*Math.pow(.5+.5*Math.cos(an*o.lobes+o.lobeP+.5*Math.sin(an)),1.6)); rr*=1+.07*Math.cos(an*sides/2+p.y*1.2)*(1-.5*f) } }
          ring.push(p.clone().addScaledVector(S,Math.cos(an)*rr).addScaledVector(B,Math.sin(an)*rr)) } rings.push(ring) });
      const rn=rings.map((g,i)=>g.map((p,s)=>{ const a=g[(s+1)%sides].clone().sub(g[(s-1+sides)%sides]), b=rings[Math.min(rings.length-1,i+1)][s].clone().sub(rings[Math.max(0,i-1)][s]); return a.cross(b).normalize() }));
      for(let i=0;i<rings.length-1;i++)for(let s=0;s<sides;s++){ const e=(s+1)%sides; for(const [x,y] of [[i,s],[i,e],[i+1,e],[i,s],[i+1,e],[i+1,s]]){ const p=rings[x][y],m=rn[x][y]; P.push(p.x,p.y,p.z); N.push(m.x,m.y,m.z);
        const a=this.n[keep[x]], w=s===sides-1&&y===0?sides:y; C.push(w/sides*TAU*Math.max(r0,.05),a.len,a.r) } } }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3)); g.setAttribute('aB',new THREE.Float32BufferAttribute(C,3)); return g }
}
// evenly loose points inside a union of ellipsoids [[x,y,z,rx,ry,rz],...]; shell>0 pushes them outward
function scatter(r,vols,n,gap,shell=.5){ const out=[]; const tot=vols.reduce((a,v)=>a+v[3]*v[4]*v[5],0); for(let t=0;t<n*40&&out.length<n;t++){ let k=r()*tot,v=vols[0]; for(const e of vols){ k-=e[3]*e[4]*e[5]; if(k<0){v=e;break} }
    const a=r()*TAU,u=r()*2-1,s=Math.sqrt(1-u*u),d=Math.pow(r(),lerp(.33,.12,shell)); const p=V(v[0]+Math.cos(a)*s*d*v[3],v[1]+u*d*v[4],v[2]+Math.sin(a)*s*d*v[5]); if(out.every(e=>e.distanceTo(p)>gap))out.push(p) } return out }

// ---------------------------------------------------------------- cards
// clump: {c, r:[along,vertical,across], d:outward dir, n:cards, size, tiles:[], tone, kind, sway, droop}
function cards(r,clumps,crown,q,o={}){ const pos=[],ax=[],nr=[],mm=[],X=V(),Z=V(),u=V(),p=V(),N=V(),A=V(); const k=q<.75?.56:1, grow=q<.75?1.26:1;
  for(const c of clumps){ X.copy(c.d); X.y*=.5; if(X.lengthSq()<1e-4)X.set(1,0,0); X.normalize(); Z.crossVectors(X,UP).normalize(); const Y=V().crossVectors(Z,X).normalize(), ph=r()*TAU, sd=r()*50, R=(c.r[0]+c.r[1]+c.r[2])/3, m=Math.max(4,Math.round(c.n*k));
    const cn=c.c.clone().sub(crown.c); cn.set(cn.x/crown.r[0],cn.y/crown.r[1],cn.z/crown.r[2]); if(cn.lengthSq()>1)cn.normalize();
    for(let i=0;i<m;i++){ const a=r()*TAU, y=1-2*r(), s=Math.sqrt(1-y*y); u.set(Math.cos(a)*s,y,Math.sin(a)*s); if(u.y<-.35&&r()<.55)u.y*=-1;
      const bump=.66+.74*noise(u.x*1.9+sd,u.z*1.9+u.y*1.6+sd), d=Math.min(1.16,lerp(.42,1.03,Math.pow(r(),.45))*bump); const lone=r()<(o.loose??.05)?(o.far??1.12):1;
      p.copy(c.c).addScaledVector(X,u.x*c.r[0]*d*lone).addScaledVector(Y,u.y*c.r[1]*d*lone).addScaledVector(Z,u.z*c.r[2]*d*lone);
      N.set(0,0,0).addScaledVector(X,u.x).addScaledVector(Y,u.y*1.15).addScaledVector(Z,u.z).normalize(); A.copy(N).multiplyScalar(.75).addScaledVector(X,.55); A.y-=(c.droop??o.droop??.15); A.x+=r.range(-.5,.5); A.y+=r.range(-.35,.35); A.z+=r.range(-.5,.5); A.normalize();
      // open sky above? other clumps overhead put this one in cool shade
      let occ=0; for(const e of clumps){ if(e===c||e.ghost)continue; const dy=e.c.y-p.y; if(dy<.25)continue; const hx=e.c.x-p.x,hz=e.c.z-p.z,h=Math.sqrt(hx*hx+hz*hz)/((e.r[0]+e.r[2])*.52+dy*.18); if(h<1)occ+=(1-h*h)*(e.solid??.75) }
      const ao=clamp(1-.62*Math.min(1,occ*.62)*(c.sunny?.25:1))*lerp(.70,1,smooth(-.7,.25,u.y*d))*lerp(.72,1,smooth(.42,.85,d));
      N.multiplyScalar(o.mass??.62).addScaledVector(cn,1-(o.mass??.62)); N.y+=.10; N.normalize();
      pos.push(p.x,p.y,p.z,c.size*grow*r.range(.78,1.2)*(lone>1?(o.far?.85:.6):1)); ax.push(A.x,A.y,A.z,r.pick(c.edge&&(lone>1||d>.72&&r()<.6)?c.edge:c.tiles)); nr.push(N.x,N.y,N.z,ao); mm.push(ph+r.range(-.3,.3),(c.tone||0),c.kind||0,(c.sway??.05)) } }
  return cardGeo(pos,ax,nr,mm) }
function cardGeo(pos,ax,nr,mm){ // nearest to the visitor (+z) first, so hidden cards are rejected early
  const od=[...Array(pos.length/4).keys()].sort((a,b)=>pos[b*4+2]-pos[a*4+2]), re=a=>{ const o=new Float32Array(a.length); od.forEach((k,i)=>{ for(let j=0;j<4;j++)o[i*4+j]=a[k*4+j] }); return o }; pos=re(pos); ax=re(ax); nr=re(nr); mm=re(mm);
  const g=new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3)); g.setIndex([0,1,2,0,2,3]); g.instanceCount=pos.length/4;
  for(const [k,a] of [['iPos',pos],['iAxis',ax],['iN',nr],['iM',mm]]) g.setAttribute(k,new THREE.InstancedBufferAttribute(a,4));
  const b=new THREE.Box3(),v=V(); for(let i=0;i<pos.length;i+=4)b.expandByPoint(v.set(pos[i],pos[i+1],pos[i+2])); g.boundingBox=b.expandByScalar(1); g.boundingSphere=b.getBoundingSphere(new THREE.Sphere()); return g }
const shadowOf = (cl,den=.8) => cl.filter(c=>!c.ghost).map(c=>({x:c.c.x,y:c.c.y,z:c.c.z,r:(c.r[0]+c.r[2])*.5,density:c.den??den}));
// bark: gouache tones with long cracks that run along the limb, moss on upper faces and round the foot
function barkOf(name,o){ return once('bark'+name,()=>new THREE.ShaderMaterial({ uniforms:uniforms({ cHi:{value:hex(o.hi)},cLit:{value:hex(o.lit)},cMid:{value:hex(o.mid)},cSh:{value:hex(o.shade)},cMoss:{value:hex(mixc(PAL.moss,'#a89a62',.28))},uMoss:{value:o.moss},uCrack:{value:o.crack} }),
  vertexShader:`attribute vec3 aB; varying vec3 vN,vW,vB; varying float vY; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vB=aB; vY=position.y; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:GLSL+`uniform vec3 cHi,cLit,cMid,cSh,cMoss; uniform float uMoss,uCrack; varying vec3 vN,vW,vB; varying float vY;
    void main(){ vec3 n=normalize(vN); vec2 b=vB.xy; float thick=smoothstep(.03,.22,vB.z), px=fwidth(b.x)*9.; float fade=1.-smoothstep(.25,1.1,px);
      float w1=vnoise(vec2(b.x*3.,b.y*.8))*.5; float s1=vnoise(vec2(b.x*8.+w1*4.,b.y*1.15)), s2=vnoise(vec2(b.x*19.+w1*6.,b.y*2.3+9.)), big=fbm2(vec2(b.x*1.6,b.y*.9)+3.)-.5;
      float l=dot(n,uSun)*.5+.5, sun=treeShade(vW); l+=big*.26*thick+(s1-.5)*.20*thick*fade;
      float e=.018+fwidth(l); vec3 c=mix(cSh,cMid,smoothstep(.40-e,.40+e,l)); c=mix(c,cLit,smoothstep(.65-e,.65+e,l)*mix(.2,1.,sun)); c=mix(c,cHi,smoothstep(.87-e,.87+e,l)*sun);
      float crack=(1.-smoothstep(.02,.055+.03*big+fwidth(s1)*1.2,abs(s1-.47)))*smoothstep(.35,.55,s2+big)*fade*thick*uCrack; c=mix(c,mix(cSh,c,.28),crack);
      float nick=(1.-smoothstep(.02,.055+fwidth(s2)*1.2,abs(s2-.5)))*smoothstep(.55,.62,s1)*fade*thick*uCrack; c=mix(c,mix(cSh,cMid,.4),nick*.45);
      float m=smoothstep(.52,.60,n.y*.55+big*.8+(s1-.5)*.35+(vnoise(vW.xy*7.+vW.z*5.)-.5)*.34+big*1.1+.27*exp(-max(vY,0.)*1.5)+.12)*uMoss*thick; c=mix(c,mix(cMoss*vec3(.42,.72,.70),mix(cMoss*vec3(.72,.92,.82),cMoss*1.08,smoothstep(.66,.70,l)*sun),smoothstep(.44,.48,l)),m);
      gl_FragColor=vec4(aerial(relight(shady(c,.3+.7*sun),vW,n),distance(vW,cameraPosition)),1.);
      #include <colorspace_fragment>
    }` })) }
const barkMat = () => barkOf('wood',{hi:mixc(PAL.barkLit,'#fff1d0',.45),lit:PAL.barkLit,mid:PAL.bark,shade:PAL.barkShade,moss:.82,crack:.8});
const cherryBark = () => barkOf('cherry',{hi:'#c79a8c',lit:'#92706a',mid:'#66505a',shade:'#43394e',moss:.55,crack:.8});
function build(parts,mats,name,o={}){ const g=new THREE.Group(); g.name=name; const inner=new THREE.Group(); g.add(inner); const S=o.scale||[1,1,1], ry=o.ry||0; inner.scale.set(...S); inner.rotation.y=ry;
  for(const [geo,mat] of [[parts.bark,mats[0]],[parts.leaf,mats[1]]]) if(geo){ const m=new THREE.Mesh(geo,mat); inner.add(m) }
  const c=Math.cos(ry),s=Math.sin(ry); g.userData.shadow=parts.shadow.map(e=>{ const x=e.x*S[0],z=e.z*S[2]; return {x:x*c+z*s,y:e.y*S[1],z:-x*s+z*c,r:e.r*(S[0]+S[2])/2,density:e.density} }); return g }

// ---------------------------------------------------------------- the trees
function roots(sk,r,n,R,len,ph){ for(let k=0;k<n;k++){ const a=ph+k/n*TAU+r.range(-.3,.3), L=len*r.range(.7,1.2), c=Math.cos(a),s=Math.sin(a); const id=sk.path(2,[V(c*R*.9,.34,s*R*.9),V(c*(R+L*.45),.06,s*(R+L*.45)),V(c*(R+L)+r.range(-.2,.2),-.25,s*(R+L)+r.range(-.2,.2))],k*9+3,.05,0); const p=sk.paths[sk.paths.length-1]; sk.rt=(sk.rt||[]).concat([[p,R]]) } }
export function frameTree(seed=1,q=1){ const v=seed%3, hi=q>=.75; const P=once(`frame${v}${hi}`,()=>{ const r=rng(101+v*17), sk=new Skeleton();
    const trunk=[V(0,-.35,0),V(-.10,.8,.05),V(-.28,2.2,.05+r.range(-.1,.1)),V(-.02,3.7,-.05),V(.40,5.0,.05),V(.62,6.4,-.1),V(.35,8.0,-.5),V(.1,9.9,-.2)]; sk.path(-1,trunk,v*7,.02); const nt=sk.n.length, from=Math.round(nt*.42);
    const near=y=>{ let b=from; sk.n.forEach((a,i)=>{ if(i<nt&&Math.abs(a.p.y-y)<Math.abs(sk.n[b].p.y-y))b=i }); return b };
    const j=()=>r.range(-.45,.45), limbs=[[3.9,[2.0,5.3,.7],[4.3,6.6,1.1],[6.4,6.1,1.0]],[4.7,[2.3,6.9,-.5],[4.4,8.5,-1.0],[6.0,8.6,-.9]],[4.4,[-1.6,6.0,.4],[-3.1,7.6,.7]],[5.6,[1.1,8.0,1.3],[1.7,9.9,1.7]],[7.0,[-.5,9.0,-.9],[-1.6,10.6,-1.0]],[4.2,[.9,5.6,1.8],[2.1,6.6,3.1]]];
    for(const [y,...pts] of limbs) sk.path(near(y),pts.map((p,i)=>V(p[0]+j()*(i?1:.4),p[1]+j()*.6,p[2]+j())),r()*90,.10,.95);
    const fk=V(.4,5,0), T=scatter(r,[[.6,9.1,0,3.7,2.5,3.1],[4.4,7.7,.2,2.9,1.7,2.4],[-2.2,7.6,.2,2.0,1.5,2.2],[2.6,6.2,2.0,2.2,.8,1.2]],66,.98,.5).concat(limbs.map(l=>V(...l[l.length-1]).add(V(j()*.3,.15,j()*.3)))).sort((a,b)=>a.distanceTo(fk)-b.distanceTo(fk));
    // sprays that hang off the overhanging bough and catch the sun against the shade
    const S=[]; for(let k=0;k<26;k++){ const u=r(); S.push(V(lerp(1.2,7.4,Math.pow(u,.7))+r.range(-.3,.3),lerp(5.5,5.2,u)+r.range(-.35,.9),r.range(-.9,2.7))) } for(let k=0;k<7;k++)S.push(V(r.range(-3.6,-.9),r.range(5.3,6.4),r.range(-.6,2.4)));
    const clumps=[]; for(const t of T){ const id=sk.reach(t,r()*99,{from,bf:.30}); const a=sk.n[id], d=a.p.clone().sub(sk.n[Math.max(0,a.par)].p).normalize(), s=r.range(.62,1.25); clumps.push({c:t,r:[1.18*s,.66*s,1.02*s],d,n:Math.round(128*s*s),size:.74,tiles:[4,5,6,7],edge:[0,1,2,3],tone:r.range(-.05,.05),sway:.045}) }
    for(const t of S){ const id=sk.reach(t,r()*99,{from,bf:.12,up:.05,arch:.16}); const a=sk.n[id], d=a.p.clone().sub(sk.n[Math.max(0,a.par)].p).normalize(), s=r.range(.7,1.2); clumps.push({c:t,r:[.86*s,.20*s,.62*s],d,n:Math.round(24*s),size:.74,tiles:[0,1,2,3],sunny:r()<.7,tone:r.range(.10,.22),sway:.085,droop:.35,den:.4,solid:.25}) }
    roots(sk,r,5,.6,1.0,r()*6); sk.thick(.52,.016,1.75); const bark=sk.tubes({sides:hi?20:12,knob:1,flare:.75,flareH:.65,lobes:5,lobeP:r()*6});
    return { sk, clumps, bark, leaf:cards(r,clumps,{c:V(1.4,7.6,.1),r:[5.2,3.6,3.6]},q,{mass:.60,loose:.16,far:1.24}), shadow:shadowOf(clumps,.85) } });
  return build(P,[barkMat(),leafMat(q,'frame',{pal:GREEN,vary:0,step:[.20,.38,.57,.85],twig:'#3f8a62'})],'frameTree') }

/* a bonsai, made at five times its size: a trunk with a bend in it and flat clouds of green, each on its own bough */
export function bonsai(v=0,q=1){ const hi=q>=.75; const P=once('bonsai'+v+hi,()=>{ const r=rng(311+v*29), sk=new Skeleton(), m=v%2?-1:1;
    sk.path(-1,[V(0,-.2,0),V(.42*m,.55,.05),V(.86*m,1.25,.12),V(.62*m,1.95,.02),V(-.10*m,2.55,-.10),V(-.28*m,3.2,-.02),V(.05*m,3.85,.06)],v*7+3,.02); const pads=[];
    const limb=(y,x,...p)=>{ const id=sk.path(sk.near(x*m,y,0),p.map(e=>V(e[0]*m,e[1],e[2])),r()*90,.10,.35); pads.push([sk.n[id].p.clone(),p[p.length-1][3]]) };
    limb(1.35,.86,[1.6,1.65,.35],[2.45,1.75,.55,1.0]); limb(1.9,.62,[-.5,2.1,.55],[-1.65,2.15,.75,.95]); limb(2.3,.2,[.7,2.7,-.55],[1.45,2.95,-.75,.8]); limb(2.7,-.2,[-1.0,3.0,-.35],[-1.55,3.15,-.5,.72]); limb(3.1,-.28,[.4,3.4,.45],[.95,3.6,.5,.62]); pads.push([V(.05*m,4.05,.06),.85]);
    const clumps=[]; for(const[p,s]of pads){ const n=Math.round(7*s)+2; for(let k=0;k<n;k++){ const a=k/n*TAU+r(), R=k?.62*s*r.range(.6,1.05):0, c=V(p.x+Math.cos(a)*R*1.15,p.y+.14+(k?0:.14)+r.range(-.03,.05),p.z+Math.sin(a)*R*.9); clumps.push({c,r:[.46*s+.1,.17,.42*s+.1],d:V(Math.cos(a),.15,Math.sin(a)),n:Math.round(44*(.6+s*.6)),size:.27,tiles:[4,5,6,7],edge:[0,1,2,3],tone:r.range(-.05,.07),sway:.012,droop:-.25,solid:.5}) } }
    roots(sk,r,5,.30,.45,1.3); sk.thick(.30,.012,1.8); return { sk, clumps, bark:sk.tubes({sides:hi?14:10,knob:1.5,flare:.8,flareH:.35,lobes:5,lobeP:2}), leaf:cards(r,clumps,{c:V(0,2.7,0),r:[2.6,2,1.7]},q,{mass:.7,loose:.03}), shadow:[] } });
  return build(P,[barkOf('pine',{hi:'#c9a78c',lit:'#96735f',mid:'#6a5250',shade:'#453b4a',moss:.35,crack:.9}),leafMat(q,'bonsai',{pal:GREEN,vary:0,step:[.18,.36,.56,.84],twig:'#3f6d54'})],'bonsai') }
export function sakura(q=1){ const hi=q>=.75; const P=once('sakura'+hi,()=>{ const r=rng(77), sk=new Skeleton();
    sk.path(-1,[V(0,-.3,0),V(.17,.6,.02),V(.12,1.35,.05),V(-.14,2.05,.05),V(-.62,2.9,.18),V(-.86,4.0,.10),V(-1.35,5.3,-.25),V(-1.5,6.9,-.5)],5,.03); const f=sk.near(-.1,1.95,.05), limb=(at,...p)=>sk.path(sk.near(...at),p.map(e=>V(...e)),r()*90,.12,.5);
    limb([-.05,1.8,.05],[.55,2.75,-.05],[1.05,3.6,-.1],[1.15,5.0,-.4],[.95,6.9,-.3]); limb([.95,3.4,-.1],[2.1,4.1,.5],[3.9,4.5,.7]); limb([-.62,2.9,.18],[-1.9,3.6,.7],[-3.7,4.4,.9]); limb([1.1,3.9,-.1],[1.9,4.9,-1.4],[2.8,5.7,-1.9]);
    limb([-.8,3.4,.1],[-1.4,4.4,-1.1],[-2.5,5.2,-2.0]); limb([.35,2.5,0],[.35,3.4,1.2],[.5,4.4,2.6]); limb([-.86,4.1,.1],[-.5,5.0,.8],[.05,6.3,.9]);
    const T=scatter(r,[[0,5.3,0,4.3,2.7,3.5],[-2.7,4.2,.4,1.9,1.1,1.7],[2.8,4.0,.4,1.9,1.1,1.7]],104,.80,.6).filter(p=>p.y>2.8).sort((a,b)=>a.distanceTo(sk.n[f].p)-b.distanceTo(sk.n[f].p));
    const tips=[]; for(let k=0;k<44;k++){ const a=k/44*TAU*3.1+r()*.6, y=r()<.5?r.range(2.7,3.7):r.range(4.4,7.6), R=y<4?r.range(4.1,5.0):4.9*Math.sqrt(Math.max(.05,1-Math.pow((y-4.8)/3.4,2))); tips.push(V(Math.cos(a)*R,y,Math.sin(a)*R*.82)) }
    const clumps=[]; for(const t of T){ const id=sk.reach(t,r()*99,{from:f-1,bf:.34,up:.8,wob:.2}); const a=sk.n[id], d=a.p.clone().sub(sk.n[a.par].p).normalize(), s=r.range(.62,1.25); t.y+=.16; clumps.push({c:t,r:[.80*s,.32*s,.46*s],d,n:Math.round(50*s*s),size:.50,tiles:[8,9,10,11],tone:r.range(-.06,.05),sway:.05,droop:.05}) }
    for(const t of tips){ const id=sk.reach(t,r()*99,{from:f-1,bf:.2,up:.1,arch:.14}); const a=sk.n[id], d=a.p.clone().sub(sk.n[a.par].p).normalize(), s=r.range(.7,1.1); if(t.y<4)d.y-=.5; clumps.push({c:t,r:[.72*s,.22*s,.30*s],d:d.normalize(),n:Math.round(26*s),size:.46,tiles:[8,9,10,11],tone:r.range(.05,.14),sway:.09,droop:t.y<4?.55:-.1,den:.4,solid:.3}) }
    roots(sk,r,5,.42,.7,1.1); sk.thick(.40,.013,2.0); const bark=sk.tubes({sides:hi?18:12,knob:1.2,flare:.7,flareH:.5,lobes:5,lobeP:1.4});
    return { sk, clumps, bark, leaf:cards(r,clumps,{c:V(0,4.7,0),r:[4.8,3.4,3.8]},q,{mass:.58,loose:.08}), shadow:shadowOf(clumps,.7) } });
  return build(P,[cherryBark(),leafMat(q,'sakura',{pal:PINK,vary:0,twig:'#5a4450',leaf:.30,vein:.34,step:[.22,.40,.60,.86]})],'sakura') }

export function roundTree(seed=1,q=1){ const v=seed%4, hi=q>=.75, s0=rng(seed*13+5); const P=once(`round${v}${hi}`,()=>{ const r=rng(301+v*11), sk=new Skeleton(), lx=r.range(-.3,.3);
    sk.path(-1,[V(0,-.25,0),V(lx*.6,.8,0),V(lx,1.7,.1)],v*3,.03); const f=sk.n.length-1; const W=r.range(2.1,2.6), H=r.range(1.7,2.1), off=r.range(-.6,.6);
    const T=scatter(r,[[0,3.5,0,W,H*.85,W*.9],[off,4.6,.1,W*.62,H*.72,W*.6],[-off*2.2,2.8,.3,W*.6,H*.5,W*.6]],23,.98,.6).filter(p=>p.y>1.55).sort((a,b)=>a.distanceTo(sk.n[f].p)-b.distanceTo(sk.n[f].p));
    const clumps=T.map(t=>{ const id=sk.reach(t,r()*99,{from:f-2,bf:.35}); const a=sk.n[id], d=a.p.clone().sub(sk.n[a.par].p).normalize(), s=r.range(.75,1.25); return {c:t,r:[1.0*s,.68*s,.95*s],d,n:Math.round(74*s*s),size:.72,tiles:[4,5,6,7],edge:[4,5,0,1],tone:r.range(-.04,.05),sway:.04} });
    sk.thick(.21,.014,1.8); return { bark:sk.tubes({sides:8,knob:1,flare:.6,flareH:.35,lobes:4,lobeP:r()*6}), leaf:cards(r,clumps,{c:V(0,3.3,0),r:[W*1.15,H*1.4,W*1.1]},q,{mass:.55,loose:.05}), shadow:shadowOf(clumps,.85) } });
  const s=.87*s0.range(.90,1.12); return build(P,[barkMat(),leafMat(q,'round',{pal:LUM,vary:.10,step:[.21,.40,.59,.84]})],'roundTree',{ry:s0()*TAU,scale:[s*s0.range(.94,1.08),s*s0.range(.95,1.12),s]}) }

export function cedar(seed=1,q=1){ const v=seed%4, hi=q>=.75, s0=rng(seed*7+3); const P=once(`cedar${v}${hi}`,()=>{ const r=rng(401+v*13), sk=new Skeleton(), H=10, b=r.range(-.15,.15);
    sk.path(-1,[V(0,-.25,0),V(b*.6,2.5,0),V(b,6,b*.4),V(b*.5,H-.4,0)],v,.012); const nt=sk.n.length; const clumps=[]; let a=r()*6;
    for(let y=1.9;y<H-.5;){ const u=(y-1.9)/(H-1.9), W=lerp(1.85,.20,Math.pow(u,.85))*lerp(.72,1,smooth(0,.12,u))*r.range(.70,1.20), m=u<.35?5:u<.75?4:3; for(let k=0;k<m;k++){ a+=TAU/m*r.range(.8,1.2); const w=W*r.range(.72,1.12), t=V(b*.8+Math.cos(a)*w*.62,y+r.range(-.2,.2)-w*.22,Math.sin(a)*w*.62), d=V(Math.cos(a),-.5,Math.sin(a)).normalize(); clumps.push({c:t,r:[w*.50,.13+w*.05,w*.34],d,n:Math.round(lerp(17,8,u)),size:lerp(.95,.58,u)*r.range(.9,1.1),tiles:[12,13],tone:r.range(-.03,.10),sway:.03,droop:.62,solid:.5});
        if(hi&&k===0&&u<.6)sk.path(Math.min(nt-3,Math.round(u*nt+nt*.16)),[t.clone().add(V(0,.05,0))],k,.05) } a+=.9; y+=lerp(.60,.36,u) }
    clumps.push({c:V(b*.5,H-.25,0),r:[.12,.42,.12],d:V(0,1,0),n:9,size:.55,tiles:[12,13],tone:.03,sway:.05,droop:-1.2,solid:.1});
    sk.thick(.24,.02,1.6); for(let i=0;i<nt;i++)sk.n[i].r=lerp(.25,.03,i/nt); return { bark:sk.tubes({sides:7,knob:.8,flare:.5,flareH:.4,lobes:4,lobeP:1}), leaf:cards(r,clumps,{c:V(0,3.5,0),r:[1.2,7,1.2]},q,{mass:.42,loose:.03}), shadow:shadowOf(clumps,.8).filter((_,i)=>i%2===0) } });
  const s=s0.range(.82,1.16); return build(P,[barkMat(),leafMat(q,'cedar',{pal:FIR,vary:.10,leaf:.26,vein:0,step:[.20,.38,.60,.82]})],'cedar',{ry:s0()*TAU,scale:[s*s0.range(.9,1.1),s,s*s0.range(.9,1.1)]}) }

export function bush(seed=1,kind='green',q=1){ const v=seed%3, hi=q>=.75, az=kind==='azalea', s0=rng(seed*5+1); const P=once(`bush${v}${az}${hi}`,()=>{ const r=rng(501+v*9), n=6+v, clumps=[]; for(let k=0;k<n;k++){ const a=k/n*TAU+r.range(-.4,.4), d=k===0?0:r.range(.52,.88), s=r.range(.75,1.15); clumps.push({c:V(Math.cos(a)*d*1.05,(k===0?.72:r.range(.24,.46)),Math.sin(a)*d*.8),r:[.52*s,.40*s,.48*s],d:V(Math.cos(a),.3,Math.sin(a)),n:Math.round(40*s),size:.42,tiles:[4,5,6,7,0],sway:.018,tone:r.range(-.04,.04)}) }
    const all=clumps.slice(); if(az)for(const c of clumps)for(let k=0;k<4;k++){ const a=r()*TAU, e=r.range(.05,1.1); all.push({ghost:1,c:c.c.clone().add(V(Math.cos(a)*c.r[0]*Math.cos(e)*1.05,c.r[1]*Math.sin(e)*1.05+.03,Math.sin(a)*c.r[2]*Math.cos(e)*1.05)),r:[.11,.06,.11],d:V(Math.cos(a),.6,Math.sin(a)),n:q<.75?8:4,size:.21,tiles:[8,9,10,11],kind:1,tone:.12,sway:.018}) }
    return { leaf:cards(r,all,{c:V(0,.3,0),r:[1.2,.9,1.1]},q,{mass:.6,loose:0}), shadow:shadowOf(clumps,.9) } });
  const s=s0.range(.88,1.3); return build(P,[null,leafMat(q,'bush',{pal:GREEN.map((c,i)=>mixc(c,LUM[i],.45)),flower:['#a2568f','#c9689c','#ea86a8','#f7aebf','#ffe0e4'],vary:.10,leaf:.30,step:[.24,.45,.64,.88]})],'bush-'+kind,{ry:s0()*TAU,scale:[s*s0.range(.95,1.2),s,s]}) }

export function bamboo(seed=1,q=1){ const v=seed%2, hi=q>=.75, s0=rng(seed*3+9); const P=once(`bamboo${v}${hi}`,()=>{ const r=rng(601+v*7), clumps=[], geos=[]; for(let k=0;k<11;k++){ const a=r()*TAU, d=Math.sqrt(r())*.55, H=r.range(3.4,5.2), la=r.range(-.5,.9), L=r.range(.4,1.3), b=V(Math.cos(a)*d,-.1,Math.sin(a)*d); const at=u=>V(b.x+Math.cos(la)*L*Math.pow(u,2.3),b.y+H*(u-.06*Math.pow(u,4)*L),b.z+Math.sin(la)*L*Math.pow(u,2.3));
      const sk=new Skeleton(), m=12; for(let i=0;i<=m*2;i++){ const u=Math.floor(i/2)/m+(i&1?.012:0); sk.n.push({p:at(Math.min(u,1)),par:i-1,len:0,w:0,kids:i<m*2?1:0,r:lerp(.036,.008,u)*(i&1?.86:1.12)}) } sk.paths.push(sk.n.map((_,i)=>i)); geos.push(sk.tubes({sides:6,knob:0,flare:0,flareH:1,lobes:1,lobeP:0,}));
      for(let i=0;i<6;i++){ const u=lerp(.42,.99,(i+r()*.6)/6), p=at(u), e=r()*TAU, o=r.range(.12,.42)*(1.2-u*.6); clumps.push({c:p.add(V(Math.cos(e)*o,r.range(0,.12),Math.sin(e)*o)),r:[.34,.14,.26],d:V(Math.cos(e),-.1,Math.sin(e)),n:7,size:.52,tiles:[14,15],tone:r.range(-.02,.10),sway:.09*u,droop:.75,den:.4,solid:.22}) } }
    return { bark:merge(geos), leaf:cards(r,clumps,{c:V(.3,2.8,0),r:[1.1,2.2,1]},q,{mass:.5,loose:.04}), shadow:shadowOf(clumps,.35).filter((_,i)=>i%2===0) } });
  return build(P,[once('culm',()=>painted({hi:'#eef3a8',lit:'#b9d46f',mid:'#74ad66',shade:'#3d7f72',brush:2})),leafMat(q,'bamboo',{pal:GREEN.map((c,i)=>mixc(c,LUM[i],.5)),vary:.06,twig:'#7da35f',leaf:.30})],'bamboo',{ry:s0.range(-.5,.5),scale:[1,s0.range(.92,1.06),1]}) }

// ---------------------------------------------------------------- drifting particles
const small = (name,f) => once(name,()=>{ const c=document.createElement('canvas'); c.width=c.height=64; const g=c.getContext('2d'); g.translate(32,32); g.rotate(-.6); f(g); return canvasTex(c) });
export const petalTexture = () => small('petal',g=>{ const p=()=>{ g.beginPath(); g.moveTo(0,25); g.bezierCurveTo(-21,14,-20,-16,-7,-25); g.lineTo(0,-17); g.lineTo(7,-25); g.bezierCurveTo(20,-16,21,14,0,25); g.closePath() }; p(); g.fillStyle=PAL.sakuraLit; g.fill(); g.save(); g.clip(); g.fillStyle=PAL.sakuraHi; g.beginPath(); g.ellipse(-8,-8,13,21,.2,0,TAU); g.fill(); g.fillStyle=PAL.sakuraMid; g.beginPath(); g.ellipse(2,27,8,13,0,0,TAU); g.fill(); g.restore() });
export const leafTexture = () => small('leaf',g=>{ g.beginPath(); g.moveTo(0,28); g.bezierCurveTo(-20,10,-15,-14,0,-29); g.bezierCurveTo(15,-14,20,10,0,28); g.closePath(); g.fillStyle=PAL.leafLit; g.fill(); g.save(); g.clip(); g.fillStyle=PAL.leafMid; g.beginPath(); g.moveTo(0,30); g.quadraticCurveTo(3,0,0,-30); g.lineTo(30,-30); g.lineTo(30,30); g.fill(); g.strokeStyle=PAL.leafHi; g.lineWidth=2; g.beginPath(); g.moveTo(0,28); g.quadraticCurveTo(3,0,0,-24); g.stroke(); g.restore() });

export function demo(q=1){ const t0=performance.now(), g=new THREE.Group(), put=(o,x,z,m)=>{ o.position.set(x,0,z); if(m)o.scale.x=-1; g.add(o); return o };
  put(frameTree(1,q),-7.5,3.5); put(frameTree(2,q),8,3,1); put(sakura(q),-3.2,-5); [[4,-9],[8,-13],[-10,-12],[13,-10],[1,-17],[-5,-19]].forEach(([x,z],i)=>put(roundTree(i+1,q),x,z)); [[-14,-19],[-12,-23],[-8,-25],[9,-22],[12,-20],[15,-24],[5,-26]].forEach(([x,z],i)=>put(cedar(i+1,q),x,z));
  [[1.6,-3],[3.2,-3.6],[-6.6,-1],[5.2,-2],[6.4,-3.5]].forEach(([x,z],i)=>put(bush(i+1,i&1?'azalea':'green',q),x,z)); put(bamboo(1,q),5,-6); console.log('trees build ms',(performance.now()-t0).toFixed(0)); return g }
