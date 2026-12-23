/* The white gallery on screen: form.js gives the shapes, baked.js the daylight on them, and the photographs are the only colour.
   One great hall along -z to a round opening, with a side hall for every kind of photograph. */
import { THREE, U, PAL, painted, rng, clamp, lerp, smooth, canvasTex } from '../kit.js';
import * as trees from '../parts/trees.js'; import { due } from '../parts/ahead.js';
import { PIECES, BAY, MOD, WX, SX, HALF, SB, CROWN, inArch } from './form.js';
import { LIGHT } from './baked.js';
import { createOutside as outside, outsideMat } from './outside.js';
export { BAY, MOD, HALF, SX }; export const DOOR=-BAY*1.5, EYE=1.62, PLAT={z:5.4,x:21}, FRONT=BAY/2;
const PI=Math.PI, INK='#1d4b57', SERIF="'Shippori Mincho',serif";

/* ---------- light on white ---------- */
export const I={ sunD:{value:new THREE.Vector3(-.37,.90,.20).normalize()}, sunK:{value:1}, end:{value:-50} };
const WHITE=`uniform vec3 sunD; uniform float sunK,end;
  float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  // from an amount of light to a white: shade leans to a cool sky, light to a warm noon. It never gets dark in here
  vec3 white(float e){ e=max(e,.24); float v=1.-exp(-.74*pow(e,1.30)); v=v*.90+.10; return vec3(pow(v,1.09),pow(v,1.04),pow(v,.95))*vec3(1.,.995,.985); }
  // faces turned to the roof and away from you catch more; the ones turned toward you stay a breath darker, so every rib has an edge
  float turn(vec3 n){ return mix(.70,1.16,.5+.5*dot(n,vec3(-.30,.74,-.60))); }
  // the sun: through the skylight of the great hall (cut by the fins that cross it), through the arched windows on its left, and through the slot over each side hall
  float sun(vec3 p,vec3 n){ if(p.z>1.7||p.z<end)return 0.; float f=smoothstep(0.,.3,dot(n,sunD)); if(f<=0.)return 0.; float ax=abs(p.x);
    if(ax>${SX.toFixed(2)}){ float t=(4.6-p.y)/sunD.y; if(t<0.)return 0.; vec3 h=p+sunD*t; float e=.02+t*.012, l=abs(mod(h.z+12.25,14.)-7.); float b=1.-smoothstep(.36-e,.36+e,l), r=abs(fract((abs(h.x)-${SX.toFixed(2)})/1.2)-.5)*1.2; return b*smoothstep(.02,.05+e,r); }
    if(p.y>${(CROWN-.3).toFixed(2)})return 0.; float t=(${CROWN.toFixed(2)}-p.y)/sunD.y; vec3 h=p+sunD*t; float e=.02+t*.009; float b=1.-smoothstep(.66-e,.66+e,abs(h.x)); float z=abs(fract(h.z/.875)-.5)*.875; b*=smoothstep(.07-e*.6,.10+e*.8,.4375-z+.02);
    float t2=(-5.15-p.x)/sunD.x; vec3 w=p+sunD*t2; float a=mod(-w.z,14.); a=min(abs(a-1.75),abs(a-12.25)); float e2=.02+t2*.02, hw=1.36*pow(max(0.,1.-pow(clamp((w.y-2.10)/1.72,0.,1.),2.05)),.7); float q=(1.-smoothstep(hw-e2,hw+e2,a))*smoothstep(.36-e2,.36+e2,w.y)*step(w.y,3.82)*smoothstep(.008,.022+e2,abs(a-.47))*smoothstep(.008,.022+e2,abs(w.y-2.45));
    return max(b,q)*f; }
  vec3 air(vec3 c,float d){ return mix(c,vec3(.80,.83,.86),(1.-exp(-max(0.,d-10.)*.014))*.5); }
  vec3 fin(vec3 c){ return c+(hash(gl_FragCoord.xy)-.5)/255.; }
`;
const u=e=>({...I,...e});
/* every surface of the building */
const whiteMat=(o={})=>new THREE.ShaderMaterial({ side:o.side??THREE.FrontSide, uniforms:u({uHot:{value:0}}),
  vertexShader:`attribute float aE; varying float vE; varying vec3 vN,vW; void main(){ vE=aE; vec4 p=vec4(position,1.); vec3 n=normal;
    #ifdef USE_INSTANCING
    p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
    #endif
    vec4 w=modelMatrix*p; vW=w.xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:WHITE+`uniform float uHot; varying float vE; varying vec3 vN,vW; void main(){ vec3 n=vN/max(length(vN),1e-4); float e=vE; vec3 c=white(e*turn(n)+sun(vW,n)*sunK*2.6*smoothstep(3.6,2.4,e)+uHot); c=mix(c,vec3(1.),smoothstep(2.6,3.6,e));
    gl_FragColor=vec4(air(c,distance(vW,cameraPosition)),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb=fin(gl_FragColor.rgb); }` });
/* the floor: the same white, polished, so the hall stands on its own reflection */
const floorMat=()=>new THREE.ShaderMaterial({ uniforms:u({tR:{value:null},mR:{value:new THREE.Matrix4()}}),
  vertexShader:`attribute float aE; uniform mat4 mR; varying float vE; varying vec3 vW; varying vec4 vR; void main(){ vE=aE; vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    #endif
    vec4 w=modelMatrix*p; vW=w.xyz; vR=mR*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:WHITE+`uniform sampler2D tR; varying float vE; varying vec3 vW; varying vec4 vR; void main(){ float d=distance(vW,cameraPosition); vec3 V=(cameraPosition-vW)/d; float s=sun(vW,vec3(0.,1.,0.)); vec3 c=white(vE*.66+s*sunK*2.6);
    vec2 q=vR.xy/vR.w; vec3 r=textureLod(tR,q,1.6).rgb*.40+(textureLod(tR,q+vec2(0.,.010),3.2).rgb+textureLod(tR,q-vec2(0.,.010),3.2).rgb+textureLod(tR,q+vec2(.006,0.),2.8).rgb+textureLod(tR,q-vec2(.006,0.),2.8).rgb)*.15;
    float f=.16+.66*pow(1.-clamp(V.y,0.,1.),2.2); c=mix(c,r*vec3(.985,.99,1.),f*(1.-s*.62));
    gl_FragColor=vec4(air(c,d),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb=fin(gl_FragColor.rgb); }` });
/* a photograph, shown exactly as it is. It comes up out of the white as it arrives */
export const photoMaterial=()=>new THREE.ShaderMaterial({ uniforms:u({map:{value:null},uIn:{value:0},uDim:{value:1},uV:{value:new THREE.Vector4(1,1,0,0)}}), vertexShader:`uniform vec4 uV; varying vec2 vU,vQ; void main(){ vQ=uv; vU=uv*uV.xy+uV.zw; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
  fragmentShader:`uniform sampler2D map; uniform float uIn,uDim; varying vec2 vU,vQ; void main(){ vec3 p=vec3(.86,.87,.875),c=p; if(uIn>0.)c=mix(p,texture2D(map,vU).rgb,smoothstep(0.,1.,uIn*1.7-(1.-vQ.y)*.7)); gl_FragColor=vec4(mix(vec3(.93,.935,.94),c,uDim),1.);
    #include <colorspace_fragment>
  }` });
/* the soft shadow a hung picture throws on its wall */
const shadeMat=()=>new THREE.ShaderMaterial({ transparent:true,depthWrite:false,uniforms:{uS:{value:new THREE.Vector4()}}, vertexShader:`varying vec2 vP; uniform vec4 uS; void main(){ vP=uv*2.-1.; vP*=uS.zw; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
  fragmentShader:`varying vec2 vP; uniform vec4 uS; float box(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); } void main(){ float a=.34*pow(1.-smoothstep(-.10,.16,box(vP-vec2(0.,.035),uS.xy)),1.6)+.22*pow(1.-smoothstep(-.16,.42,box(vP-vec2(0.,-.10),uS.xy)),1.5); gl_FragColor=vec4(.30,.36,.46,a*.82);
    #include <colorspace_fragment>
  }` });

/* ---------- pieces ---------- */
const TRIM={side:1.16,sideEnd:.80,sideIn:.95,front:1.7}, cache={}; const piece=k=>cache[k]||(cache[k]=(()=>{ const f=PIECES[k](), b=Uint8Array.from(atob(LIGHT[k]),c=>c.charCodeAt(0)), e16=new Uint16Array(b.buffer), E=new Float32Array(e16.length), g=new THREE.BufferGeometry(); for(let i=0;i<E.length;i++)E[i]=f.G[i]?9:Math.pow(e16[i]/65535,2)*4*(TRIM[k]||1);
  let X=f.X; if(k==='hallEnd'||k==='sideEnd'||k==='window'){ X=[];for(let i=0;i<f.X.length;i+=3)if(!f.G[f.X[i]])X.push(f.X[i],f.X[i+1],f.X[i+2]);X=new Uint32Array(X) }   // the round openings are open
  g.setAttribute('position',new THREE.BufferAttribute(f.P,3));g.setAttribute('normal',new THREE.BufferAttribute(f.N,3));g.setAttribute('aE',new THREE.BufferAttribute(E,1));g.setIndex(new THREE.BufferAttribute(X,1));return g })());
const M4=new THREE.Matrix4(); const row=(k,zs,mat,G,both=true)=>{ const out=[]; for(const s of both?[1,-1]:[both===0?-1:1]){ const m=new THREE.InstancedMesh(piece(k),mat,zs.length); zs.forEach((z,i)=>m.setMatrixAt(i,M4.makeTranslation(0,0,z))); m.scale.x=s; m.computeBoundingSphere(); G.add(m); out.push(m) } return out };
const constE=(g,f)=>{ const n=g.attributes.normal,E=new Float32Array(n.count); for(let i=0;i<n.count;i++)E[i]=f(n.getX(i),n.getY(i),n.getZ(i)); g.setAttribute('aE',new THREE.BufferAttribute(E,1)); return g };

/* the shafts the sun makes on its way down from the skylight: thin sheets of lit air, one between each pair of fins */
function shafts(L){ const D=I.sunD.value, n=Math.floor(L/.875)-2, top=CROWN-.12, k=top/D.y, g=new THREE.PlaneGeometry(1,1,1,1), m=new THREE.InstancedMesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:u({}),
  vertexShader:`uniform vec3 sunD; varying vec2 vU; varying float vD,vH; void main(){ vU=uv; float y=uv.y*${top.toFixed(2)}, t=(${top.toFixed(2)}-y)/sunD.y; vec3 p=vec3((uv.x-.5)*(1.36+t*.05),y,0.)-vec3(sunD.x,0.,sunD.z)*t+vec3(0.,0.,instanceMatrix[3].z); vec4 v=viewMatrix*vec4(p,1.); vD=-v.z; vH=hash_(p.z); gl_Position=projectionMatrix*v; }`.replace('void main','float hash_(float z){ return .72+.28*sin(z*2.3)*sin(z*.71+1.); } void main'),
  fragmentShader:`varying vec2 vU; varying float vD,vH; void main(){ float e=smoothstep(0.,.22,vU.x)*smoothstep(1.,.78,vU.x), a=e*mix(.35,1.,pow(vU.y,1.3))*smoothstep(0.,.05,vU.y)*smoothstep(1.2,4.5,vD)*exp(-vD*.035)*.050*vH; gl_FragColor=vec4(vec3(1.,.93,.78)*a,1.); }`}),n), M=new THREE.Matrix4(); for(let i=0;i<n;i++)m.setMatrixAt(i,M.makeTranslation(0,0,-(i+1)*.875)); m.frustumCulled=false; m.renderOrder=30; return m }
/* a round white table with a bonsai on it, for the middle of the hall */
export function planter(kind,q,mat,k=1){ const G=new THREE.Group(), lathe=(p,e)=>new THREE.Mesh(constE(new THREE.LatheGeometry(p.map(a=>new THREE.Vector2(...a)),48),e),mat);
  if(k===1){ G.add(lathe([[0,.30],[.86,.30],[.93,.287],[.95,.26],[.93,.225],[.78,.17],[.62,.09],[.60,0]].reverse(),(x,y,z)=>y>.5?1.25:y<-.2?.30:.62)); const s=new THREE.Mesh(new THREE.CircleGeometry(1.7,40).rotateX(-PI/2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,fragmentShader:`varying vec2 p; void main(){ gl_FragColor=vec4(.20,.25,.34,.50*pow(1.-smoothstep(.45,1.65,length(p)),1.6)); }`})); s.position.y=.004; s.renderOrder=3; G.add(s) }
  const y=k===1?.30:0, b=k===1?1:.62; const pot=lathe([[0,.13],[.30,.13],[.33,.155],[.36,.155],[.37,.13],[.33,.02],[.30,0]].reverse(),(x,y,z)=>y>.5?1.2:y<-.2?.35:.75); pot.position.y=y; pot.scale.set(b*1.1,b,b*.85); G.add(pot); const moss=new THREE.Mesh(new THREE.SphereGeometry(.31,24,8,0,PI*2,0,PI/2),painted({hi:PAL.grassHi,lit:PAL.grassLit,mid:PAL.grassMid,shade:PAL.grassShade,brush:.9})); moss.scale.set(b*1.1,b*.16,b*.85); moss.position.y=y+.13*b; G.add(moss);
  const t=kind==='cherry'?trees.sakura(q):trees.bonsai(kind,q); { const h=new THREE.Box3().setFromObject(t).max.y; t.scale.setScalar(.97*b/h) } t.position.y=y+.15*b; G.add(t); return G }   // whatever tree it is, it ends well below your eyes, so the round window stays clear

/* ---------- where each picture hangs in a side hall ---------- */
const size=a=>{const h=1.80*Math.pow(a,-.32);return[h*a,h]};
export function hangPictures(list){ const it=list.map((p,i)=>{const[w,h]=size(p.w/p.h);return{p,i,w,h,slot:w+.95}}), total=it.reduce((s,o)=>s+o.slot,0), walls=[[],[]]; let run=0; for(const o of it){ const k=run+o.slot*.5<=total/2||!walls[0].length?0:1; walls[k].push(o); run+=o.slot }
  const len=k=>walls[k].reduce((s,o)=>s+o.slot,0), D=Math.max(len(0),len(1)), L=Math.ceil((D+4.2)/SB)*SB;
  walls.forEach((A,k)=>{ const add=(D-len(k))/Math.max(1,A.length); let d=1.6; (k?[...A].reverse():A).forEach(o=>{o.d=d+(o.slot+add)/2;o.side=k?1:-1;d+=o.slot+add}) }); return {items:it,L,y:1.66} }
/* a picture in a plain white box frame. Its back is at z = 0, facing +z */
function hung(w,h,mat,m=.10){ const G=new THREE.Group(), f=.028, W=w+2*m+2*f, H=h+2*m+2*f, d=.055; const add=(a,b,c,x,y,z)=>{const g=constE(new THREE.BoxGeometry(a,b,c),(nx,ny,nz)=>nz>.5?1.0:ny>.5?1.25:ny<-.5?.26:.52),k=new THREE.Mesh(g,mat);k.position.set(x,y,z);G.add(k)};
  for(const s of[-1,1]){ add(f,H,d,s*(W-f)/2,0,d/2); add(W-2*f,f,d,0,s*(H-f)/2,d/2) } const bg=constE(new THREE.PlaneGeometry(W-2*f,H-2*f),()=>1.12), b=new THREE.Mesh(bg,mat); b.position.z=.034; G.add(b);
  const sm=shadeMat(), pad=.5, s=new THREE.Mesh(new THREE.PlaneGeometry(W+2*pad,H+2*pad),sm); sm.uniforms.uS.value.set(W/2,H/2,W/2+pad,H/2+pad); s.position.z=.006; s.renderOrder=2; G.add(s);
  const p=new THREE.Mesh(new THREE.PlaneGeometry(1,1),photoMaterial()); p.scale.set(w,h,1); p.position.z=.038; G.add(p); return {G,p} }

/* ---------- names ---------- */
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
/* a name in real letters: only the ink, no board behind it. It faces +z, stands on y = 0 and starts at x = 0 (dir 1) or ends there (dir -1) */
const FONT=(z,K)=>`500 ${z*K}px ${SERIF}`; let ruler; const wide=(name,z)=>{ ruler=ruler||canvas(4,4)[1]; ruler.font=FONT(1,100); return ruler.measureText(name).width/100*z };
function letters(name,z,mat){ const K=z>.3?260:340, w=wide(name,z)+.06, h=z*1.36, [c,g]=canvas(Math.ceil(w*K),Math.ceil(h*K)); g.font=FONT(z,K); g.fillStyle='#000'; g.textBaseline='alphabetic'; g.fillText(name,.03*K,(h-z*.30)*K); const t=new THREE.CanvasTexture(c); t.anisotropy=8;
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{map:{value:t},ink:{value:new THREE.Color(INK)}},vertexShader:'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform sampler2D map; uniform vec3 ink; varying vec2 u; void main(){ float a=texture2D(map,u,-.6).a; if(a<.01)discard; gl_FragColor=vec4(ink,a);
    #include <colorspace_fragment>
  }`}); const G=new THREE.Group(); for(const s of[1,-1]){ const p=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m); p.position.set(0,h/2-z*.30,s*.012); if(s<0)p.rotation.y=PI; p.renderOrder=31; G.add(p) } G.w=w; return G }
/* a slim rib, thick where it grows out of the building and fine at its tip */
function rib(pts,r0,r1,mat,seg=40){ const cu=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)),false,'centripetal'), g=new THREE.TubeGeometry(cu,seg,1,10,false), p=g.attributes.position, n=g.attributes.normal, c=new THREE.Vector3(); for(let j=0;j<=seg;j++){ cu.getPointAt(j/seg,c); const r=lerp(r0,r1,Math.pow(j/seg,.7)); for(let i=0;i<=10;i++){ const k=j*11+i; p.setXYZ(k,c.x+n.getX(k)*r,c.y+n.getY(k)*r*.8,c.z+n.getZ(k)*r*1.25) } } return new THREE.Mesh(constE(g,(x,y,z)=>y>.4?1.05:y<-.4?.34:.62),mat) }
const bead=(r,x,y,z=0)=>{ const m=new THREE.Mesh(new THREE.SphereGeometry(r,20,14),painted({hi:'#ffb39c',lit:'#f08a70',mid:'#e8745a',shade:'#c4543f',brush:.5,receive:false})); m.position.set(x,y,z); return m };
/* the name of a side hall: a fine branch grows out of the column beside its doorway and carries the letters. The coral bead at its root is on the side you turn to. All names are the same size */
function branch(name,sd,mat,small){ const G=new THREE.Group(), z=small?.25:.28, X0=4.66, X1=small?3.80:4.22, w=wide(name,z)+.06, x2=X1-w-.10, y=3.02;
  G.add(rib([[sd*X0,y-.62,0],[sd*(X0-.05),y-.30,0],[sd*(X1+.10),y-.05,0],[sd*(X1-.25),y,0],[sd*(X1-w*.6),y+.012,0],[sd*x2,y,0]],.040,.013,mat)); G.add(bead(.030,sd*x2,y)); const t=letters(name,z,mat); t.position.set(sd*(X1-w/2),y+.055,0); G.add(t);
  const hit=new THREE.Mesh(new THREE.PlaneGeometry(w+.5,.75),new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide})); hit.position.set(sd*(X1-w/2),y+.1,0); G.add(hit); G.hit=hit; return G }
/* the station's own name on the platform: the same rib, bent over like a hoop, with the word standing on a rail */
function hoop(name,mat){ const G=new THREE.Group(), z=.46, w=wide(name,z)+.06, X=w/2+.34, Y=2.35, a=.34, P=[[-X,0,0],[-X,Y-a-.3,0],[-X,Y-a,0],[-X+a*.3,Y-a*.3,0],[-X+a,Y,0],[0,Y+.03,0],[X-a,Y,0],[X-a*.3,Y-a*.3,0],[X,Y-a,0],[X,Y-a-.3,0],[X,0,0]]; G.add(rib(P,.034,.034,mat,90)); G.add(rib([[-X,1.52,0],[0,1.52,0],[X,1.52,0]],.018,.018,mat,8)); const t=letters(name,z,mat); t.position.set(0,1.60,0); G.add(t); G.add(bead(.04,X,1.52)); return G }

/* ---------- everything together ---------- */
export async function createHall({cats,q,small,nap}){ await Promise.all([document.fonts.load(`500 60px ${SERIF}`,'Photography'),document.fonts.ready]);
  if(small)PLAT.z=11; const G=new THREE.Group(), rows=Math.ceil(cats.length/2), bays=rows*4+1, L=bays*BAY, wings=[],hits=[],pics=[], mat=whiteMat(), glass=outsideMat(), fm=floorMat(), floor=new THREE.Group(); I.end.value=-L; const mid=k=>-(k+.5)*BAY, list=n=>[...Array(n).keys()];
  row('fan',list(bays+1).map(k=>-k*BAY),mat,G); await nap();
  const kind=(k,s)=>{ const r=k>>2,t=k%4; return r<rows&&t===1&&cats[r*2+(s>0?1:0)]?'door':t===2&&r<rows?'plain':'window' };
  for(const s of[1,-1])for(const t of['door','plain','window']){ const zs=list(bays).filter(k=>kind(k,s)===t).map(mid); if(!zs.length)continue; const m=new THREE.InstancedMesh(piece(t),mat,zs.length); zs.forEach((z,i)=>m.setMatrixAt(i,M4.makeTranslation(0,0,z))); m.scale.x=s; m.computeBoundingSphere(); G.add(m) } await nap();
  row('floorBay',[BAY/2,...list(bays).map(mid)],fm,floor);
  const end=new THREE.Mesh(piece('hallEnd'),mat); end.position.z=-L; G.add(end); await nap();
  // the platform: the same bays again, running left and right of the way in
  const fr=new THREE.Mesh(piece('front'),mat); fr.position.z=FRONT; G.add(fr);
  for(const s of[1,-1]){ const P=new THREE.Group(); P.position.set(s*7,0,FRONT+WX); P.rotation.y=PI/2; const n=4; /* local +x -> world -z */ row('fan',list(n+1).map(k=>s*k*BAY),mat,P,true)[1].visible=false; const w=row('window',list(n).map(k=>s*(k+.5)*BAY),mat,P,true); w[1].visible=false; G.add(P) }
  { const pf=new THREE.Mesh(constE(new THREE.PlaneGeometry(PLAT.x*2,PLAT.z-0,40,16).rotateX(-PI/2),()=>1.15),fm); { const g=pf.geometry,p=g.attributes.position,e=g.attributes.aE; for(let i=0;i<p.count;i++)e.setX(i,lerp(1.60,1.22,smooth(1.8,8.5,p.getZ(i)+PLAT.z/2))*lerp(.86,1,Math.exp(-((p.getX(i)/9)**2)))) } pf.position.set(0,-.004,PLAT.z/2); floor.add(pf); const edge=new THREE.Mesh(constE(new THREE.BoxGeometry(PLAT.x*2,.5,.12),(x,y,z)=>y>.5?1.3:.5),mat); edge.position.set(0,-.245,PLAT.z); G.add(edge) }
  for(const s of[-1,1]){ const b=hoop('Train Station',mat); b.position.set(s*9.2,0,FRONT+.9); G.add(b) }
  { const b=new THREE.Mesh(new THREE.PlaneGeometry(PLAT.x-WX,12),glass); b.rotation.y=PI; for(const s of[-1,1]){ const c=b.clone(); c.position.set(s*(WX+.42+(PLAT.x-WX)/2),5.4,FRONT-.5); G.add(c)
      let z=FRONT-.5; for(let j=0;j<=rows;j++){ const has=cats[j*2+(s>0?1:0)], z2=j<rows&&has?DOOR-j*MOD+HALF+.16:-L-1; if(z-z2>.1){ const d=new THREE.Mesh(new THREE.PlaneGeometry(z-z2,12),glass); d.rotation.y=s*PI/2; d.position.set(s*(WX+.42),5.4,(z+z2)/2); G.add(d) } if(!(j<rows&&has))break; z=z2-2*(HALF+.16) } } }   // the platform's wall and the great hall's, from the garden side
  await nap();
  await due('atlas');
  for(let i=0;i<cats.length;i++){ const c=cats[i], sd=i%2?1:-1, z=-(i>>1)*MOD+DOOR, plan=hangPictures(c.photos), o=new THREE.Group(), n=Math.round(plan.L/SB); o.position.set(sd*SX,0,z); o.rotation.y=-sd*PI/2; G.add(o);
    const wing={i,id:c.id,name:c.name,side:sd,z,o,L:plan.L,plan,pics:[]}; wings.push(wing); const zs=list(n).map(k=>-(k+.5)*SB); row('side',zs,mat,o); const F=new THREE.Group(); F.position.copy(o.position);F.rotation.copy(o.rotation);row('floorSide',zs,fm,F);floor.add(F);wing.floor=F;
    const se=new THREE.Mesh(piece('sideEnd'),mat); se.position.z=-plan.L; o.add(se); o.add(new THREE.Mesh(piece('sideIn'),mat));
    { const sill=new THREE.Mesh(constE(new THREE.PlaneGeometry(2.56,SX-WX).rotateX(-PI/2),()=>1.3),fm); sill.position.set(0,-.002,(SX-WX)/2); F.add(sill) }
    for(const it of plan.items){ const{G:h,p}=hung(it.w,it.h,mat); h.position.set(it.side*HALF,plan.y,-it.d); h.rotation.y=-it.side*PI/2; o.add(h); const e={kind:'photo',m:p,wing,i:it.i,p:it.p,w:it.w,h:it.h,d:it.d,side:it.side}; p.userData.hit=e; wing.pics.push(e); hits.push(p); pics.push(e) }
    const s=branch(c.name,sd,mat,small); s.position.z=z+BAY/2; G.add(s); s.hit.userData.hit={kind:'door',wing}; hits.push(s.hit);
    const way=new THREE.Mesh(new THREE.PlaneGeometry(2.6,3.7),new THREE.MeshBasicMaterial({visible:false})); way.position.set(sd*(WX+.05),1.85,z); way.rotation.y=-sd*PI/2; way.userData.hit={kind:'door',wing}; hits.push(way); G.add(way);
    { const b=planter(i%3===1?'cherry':i,q,mat,.62); b.position.set(.62,.46,-plan.L+.95); b.rotation.y=i*1.3; o.add(b) }
    // its outer walls are painted with the view behind them, so from a window next door they are not there
    for(const e of[-1,1]){ const x=new THREE.Mesh(new THREE.PlaneGeometry(1.0,9),glass); x.rotation.y=-sd*PI/2; x.position.set(sd*(WX+.42),4.5-.6,z+e*(HALF+.16-.5)); G.add(x); const y=new THREE.Mesh(new THREE.PlaneGeometry(plan.L+SX-WX-.42,9),glass); y.rotation.y=e>0?PI/2:-PI/2; y.position.set(e*(HALF+.16),4.5-.6,-(plan.L-(SX-WX-.42))/2); o.add(y) }
    { const w=1.5,h=2.25,{G:k,p}=hung(w,h,mat,.12); k.position.set(sd*WX,2.02,z-BAY); k.rotation.y=-sd*PI/2; G.add(k); p.userData.hit={kind:'cover',wing}; hits.push(p); wing.cover={m:p,p:c.cover,w,h,crop:true} } await nap() }
  // three bonsai down the middle. swerve: how the path bends round them
  const pots=list(rows).map(j=>-(j*MOD+BAY*3)); pots.forEach((z,j)=>{ const b=planter(j%2?'cherry':j,q,mat); b.position.z=z; b.rotation.y=j*2.1+.4; G.add(b) }); const swerve=(x,z)=>{ pots.forEach((p,j)=>{ const d=(z-p)/(z<p&&j===pots.length-1?1.15:2.3), k=Math.exp(-d*d); x+=(j%2?-1:1)*1.75*k*Math.max(0,1-Math.abs(x)/2) }); return x };
  const beams=shafts(L); G.add(beams); G.add(floor); return {beams,swerve,o:G,W:SX-.35,L,wings,hits,pics,floor,fm,mat} }

/* ---------- the world outside: see outside.js ---------- */
export const createOutside=o=>outside({...o,at:{MOD,DOOR,WX,SX,PLAT}});
