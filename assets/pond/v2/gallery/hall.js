/* The white gallery on screen: form.js gives the shapes, baked.js the daylight on them, and the photographs are the only colour.
   One great hall along -z to a round opening, with a side hall for every kind of photograph. */
import { THREE, U, PAL, painted, rng, clamp, lerp, smooth, canvasTex } from '../kit.js';
import * as trees from '../parts/trees.js'; import { due } from '../parts/ahead.js';
import { PIECES, BAY, MOD, WX, SX, HALF, SB, CROWN, inArch, outline } from './form.js';
import { LIGHT } from './baked.js';
import { createOutside as outside, outsideMat } from './outside.js'; import { hourNow, tone, setHour } from '../parts/hours.js'; import { sunRays, rayHour } from '../parts/sunlight.js';
export { BAY, MOD, HALF, SX }; export const DOOR=-BAY*1.5, EYE=1.62, PLAT={z:5.4,x:21}, FRONT=BAY/2;
const PI=Math.PI, INK='#1d4b57', SERIF="'Shippori Mincho',serif";

/* ---------- light on white ---------- */
/* the hour, as it was chosen on the homepage. By day the hall is lit by the sky alone; toward evening the daylight sinks and the paper lanterns come on. Each row: noon, golden hour, sunset, blue hour, night */
export const T=hourNow(), EVE=smooth(.20,.46,T), DEEP=1-smooth(.04,.30,T);   // DEEP: by day the shade is deeper, so the shapes stand out
 const lit=(...k)=>({value:tone(T,k)});
export const I={ sunD:{value:new THREE.Vector3(-.37,.90,.20).lerp(new THREE.Vector3(-.74,.62,.24),smooth(.15,.45,T)*(1-smooth(.6,.75,T))).normalize()}, sunK:{value:1}, end:{value:-50}, eve:{value:EVE}, dark:{value:smooth(.1,.5,T)},
  dayC:lit([.87,.88,.90],[1.19,1.03,.85],[.38,.25,.27],[.12,.12,.22],[.045,.062,.13]), sunC:lit([.80,.80,.80],[1.05,.82,.54],[1.05,.42,.19],[.035,.045,.10],[.022,.046,.11]), topC:lit([.90,.90,.92],[1.10,1.0,.84],[1,.60,.48],[.24,.26,.56],[.045,.09,.24]),
  airC:lit([.80,.83,.86],[.86,.77,.66],[.36,.21,.20],[.11,.08,.12],[.055,.045,.075]), lampC:{value:new THREE.Vector3(2.05,1.02,.40)}, photoC:lit([1,1,1],[1,.99,.97],[1,.965,.92],[.98,.93,.86],[.96,.90,.82]) };
const LX=3.7, LY=4.5, UPRIGHT=innerWidth<700||innerWidth<innerHeight, PZ=UPRIGHT?8.9:FRONT+1.75, PY=3.05, SY=3.30, STEP=3.6;   // where the lanterns hang: a pair every two bays of the great hall, a row along the platform, a row down each side hall
const WHITE=`uniform vec3 sunD,dayC,sunC,topC,airC,lampC; uniform float sunK,end,eve,dark;
  float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
  // from an amount of light to a white: shade leans to a cool sky, light to a warm noon. It never gets dark in here
  vec3 white(vec3 e){ vec3 v=1.-exp(-.74*pow(max(e,1e-4),vec3(1.30))); v=v*.90+.10*(1.-dark*.86); return vec3(pow(v.r,1.09),pow(v.g,1.04),pow(v.b,.95))*vec3(1.,.995,.985); }
  // a row of lanterns, summed as one soft line of light that swells and sinks along its length. q: how far off the line, k: turns per metre along it
  float row(vec2 q,vec2 n,float up,float z,float k){ float r=sqrt(dot(q,q)+.05), a=dot(-q,n)/r; return (.55+.45*a)*(1.+.95*exp(-r*k*.85)*(1.-up)*cos(z*k))/(r*r*.42+.55); }
  float lanterns(vec3 p,vec3 n){ if(eve<=0.)return 0.; float ax=abs(p.x), s; if(ax>${(SX-.05).toFixed(2)}&&p.z<1.7){ float c=mod(p.z+12.25,14.)-7.; s=row(vec2(c,p.y-${SY.toFixed(2)}),vec2(n.z,n.y),0.,ax-${(SX+1.8).toFixed(2)},${(2*PI/STEP).toFixed(4)})*.92*smoothstep(${(SX-2.2).toFixed(2)},${(SX+.8).toFixed(2)},ax); }
    else { float k=${UPRIGHT?'smoothstep(2.0,7.0,p.z)':'step(2.4,p.z)'}; s=0.; if(k<1.){ for(int i=0;i<2;i++){ float e=i==0?1.:-1.; s+=row(vec2(p.x-e*${LX.toFixed(2)},p.y-${LY.toFixed(2)}),n.xy,/* even where the row meets the end wall */1.-smoothstep(end+.6,end+3.5,p.z),p.z,${(2*PI/7).toFixed(4)}); } s*=1.-k; }
      if(k>0.)s+=k*row(vec2(p.z-${PZ.toFixed(2)},p.y-${PY.toFixed(2)}),vec2(n.z,n.y),0.,p.x-3.5,${(2*PI/7).toFixed(4)})*1.1; }   // seen from a phone, further back, one row's light passes softly into the other's
    return max(s,0.)*eve; }
  // all the light there is at a place: what the sky gives (worked out beforehand), the sun, the lanterns. ao: how open the place is
  vec3 light(float e,float t,float s,vec3 p,vec3 n){ return max(e*t*mix(1.,clamp(.44+e*.52,0.,1.),${DEEP.toFixed(3)}),${(.24-.08*DEEP).toFixed(3)})*dayC+s*sunK*2.6*sunC+lampC*lanterns(p,n)*(.35+.65*smoothstep(.05,.9,e)); }
  // faces turned to the roof and away from you catch more; the ones turned toward you stay a breath darker, so every rib has an edge
  float turn(vec3 n){ return mix(.70,1.16,.5+.5*dot(n,vec3(-.30,.74,-.60))); }
  // the sun: through the skylight of the great hall (cut by the fins that cross it), through the arched windows on its left, and through the slot over each side hall
  float sun(vec3 p,vec3 n){ if(p.z>1.7||p.z<end)return 0.; float f=smoothstep(0.,.3,dot(n,sunD)); if(f<=0.)return 0.; float ax=abs(p.x);
    if(ax>${SX.toFixed(2)}){ float t=(4.6-p.y)/sunD.y; if(t<0.)return 0.; vec3 h=p+sunD*t; float e=.02+t*.012, l=abs(mod(h.z+12.25,14.)-7.); float b=1.-smoothstep(.36-e,.36+e,l), r=abs(fract((abs(h.x)-${SX.toFixed(2)})/1.2)-.5)*1.2; return b*smoothstep(.02,.05+e,r); }
    if(p.y>${(CROWN-.3).toFixed(2)})return 0.; float t=(${CROWN.toFixed(2)}-p.y)/sunD.y; vec3 h=p+sunD*t; float e=.02+t*.009; float b=1.-smoothstep(.66-e,.66+e,abs(h.x)); float z=abs(fract(h.z/.875)-.5)*.875; b*=smoothstep(.07-e*.6,.10+e*.8,.4375-z+.02);
    float t2=(-5.15-p.x)/sunD.x; vec3 w=p+sunD*t2; float a=mod(-w.z,14.); a=min(abs(a-1.75),abs(a-12.25)); float e2=.02+t2*.02, hw=1.36*pow(max(0.,1.-pow(clamp((w.y-2.10)/1.72,0.,1.),2.05)),.7); float q=(1.-smoothstep(hw-e2,hw+e2,a))*smoothstep(.36-e2,.36+e2,w.y)*step(w.y,3.82)*smoothstep(.008,.022+e2,abs(a-.47))*smoothstep(.008,.022+e2,abs(w.y-2.45));
    return max(b,q*step(0.,t2))*f${UPRIGHT?'*(1.-smoothstep(-.6,1.7,p.z))':''}; }
  vec3 air(vec3 c,float d){ return mix(c,airC,(1.-exp(-max(0.,d-10.)*.014))*.5); }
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
  fragmentShader:WHITE+`uniform float uHot; varying float vE; varying vec3 vN,vW; void main(){ vec3 n=vN/max(length(vN),1e-4); float e=vE; vec3 c=white(light(min(e,3.6),turn(n),sun(vW,n)*smoothstep(3.6,2.4,e),vW,n)+uHot); c=mix(c,topC,smoothstep(2.6,3.6,e));
    gl_FragColor=vec4(air(c,distance(vW,cameraPosition)),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb=fin(gl_FragColor.rgb); }` });
/* the floor: the same white, polished, so the hall stands on its own reflection */
const floorMat=()=>new THREE.ShaderMaterial({ uniforms:u({tR:{value:null},mR:{value:new THREE.Matrix4()},edge:{value:PLAT.z}}),
  vertexShader:`attribute float aE; uniform mat4 mR; varying float vE; varying vec3 vW; varying vec4 vR; void main(){ vE=aE; vec4 p=vec4(position,1.);
    #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    #endif
    vec4 w=modelMatrix*p; vW=w.xyz; vR=mR*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:WHITE+`uniform sampler2D tR; uniform float edge; varying float vE;
  // the platform is paved: white slabs, a stone edge and the yellow line you wait behind. x: how much of a joint, y: the yellow line, z: its studs, w: how matt it is
  vec4 paving(vec3 p,float d){ if(p.z<1.95)return vec4(0.); float z=edge-p.z, in_=smoothstep(1.95,edge>8.?6.5:2.6,p.z); vec2 w=fwidth(p.xz)+1e-4; float j; vec2 g=vec2(p.x/1.3+.5,z/1.3); if(z>1.02){ g=vec2(p.x/1.3+.5+.5*mod(floor((z-1.02)/1.3),2.),(z-1.02)/1.3); } else g=vec2(p.x/.65,.5);
    vec2 a=(.5-abs(fract(g)-.5))*vec2(z>1.02?1.3:.65,1.3); if(z<1.02)a.y=9.; j=max(1.-smoothstep(.006,.006+w.x*1.4,a.x),1.-smoothstep(.006,.006+w.y*1.4,a.y))*min(1.,.02/max(w.y,.012)); for(int i=0;i<3;i++){ float e=i==0?.44:i==1?.96:1.02; j=max(j,(1.-smoothstep(.006,.006+w.y*1.4,abs(z-e)))*min(1.,.03/w.y)); }
    float y=smoothstep(.44-w.y,.44+w.y,z)*(1.-smoothstep(.96-w.y,.96+w.y,z)); vec2 q=(fract(vec2(p.x,z-.44)/.104)-.5)*.104; float o=length(q), k=(1.-smoothstep(.030,.030+max(w.x,w.y)*.8,o))*(1.-smoothstep(.02,.07,max(w.x,w.y))); return vec4(j,y,k*(.5-.9*q.y/.030),1.)*vec4(in_,1.,1.,in_); } varying vec3 vW; varying vec4 vR; void main(){ float d=distance(vW,cameraPosition); vec3 V=(cameraPosition-vW)/d; float s=sun(vW,vec3(0.,1.,0.)); vec3 c=white(light(vE*.66,1.,s,vW,vec3(0.,1.,0.)));
    vec2 q=vR.xy/vR.w; vec3 r=textureLod(tR,q,1.6).rgb*.40+(textureLod(tR,q+vec2(0.,.010),3.2).rgb+textureLod(tR,q-vec2(0.,.010),3.2).rgb+textureLod(tR,q+vec2(.006,0.),2.8).rgb+textureLod(tR,q-vec2(.006,0.),2.8).rgb)*.15;
    float f=.16+.66*pow(1.-clamp(V.y,0.,1.),2.2); vec4 v=paving(vW,d); f*=1.-.70*v.w; c*=1.+.05*v.w-.17*v.x; c=mix(c,c*vec3(1.16,.70,.11)*(1.+.30*v.z),v.y); f*=1.-.88*v.y; c=mix(c,r*vec3(.985,.99,1.),f*(1.-s*.62));
    gl_FragColor=vec4(air(c,d),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb=fin(gl_FragColor.rgb); }` });
/* a photograph, shown exactly as it is. It comes up out of the white as it arrives */
export const photoMaterial=()=>new THREE.ShaderMaterial({ uniforms:u({map:{value:null},uIn:{value:0},uDim:{value:1},uV:{value:new THREE.Vector4(1,1,0,0)}}), vertexShader:`uniform vec4 uV; varying vec2 vU,vQ; void main(){ vQ=uv; vU=uv*uV.xy+uV.zw; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
  fragmentShader:`uniform sampler2D map; uniform float uIn,uDim; uniform vec3 photoC,dayC,lampC; uniform float eve; varying vec2 vU,vQ; void main(){ vec3 b=min(dayC+lampC*eve*.36,vec3(1.)), p=vec3(.86,.87,.875)*b,c=p; if(uIn>0.)c=mix(p,texture2D(map,vU).rgb*photoC,smoothstep(0.,1.,uIn*1.7-(1.-vQ.y)*.7)); gl_FragColor=vec4(mix(vec3(.93,.935,.94)*b*(1.-.72*eve),c,uDim),1.);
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
  fragmentShader:`uniform vec3 sunC; varying vec2 vU; varying float vD,vH; void main(){ float e=smoothstep(0.,.22,vU.x)*smoothstep(1.,.78,vU.x), a=e*mix(.35,1.,pow(vU.y,1.3))*smoothstep(0.,.05,vU.y)*smoothstep(1.2,4.5,vD)*exp(-vD*.035)*${(.050+.020*DEEP).toFixed(3)}*vH; gl_FragColor=vec4(vec3(1.,.93,.78)*min(sunC*1.25,vec3(1.))*a,1.); }`}),n), M=new THREE.Matrix4(); for(let i=0;i<n;i++)m.setMatrixAt(i,M.makeTranslation(0,0,-(i+1)*.875)); m.frustumCulled=false; m.renderOrder=30; return m }
/* what is painted and stands indoors takes the light of the lanterns, not of the sky outside */
const IN_={uTSh:{value:new THREE.Color().setRGB(1,1,1)},uTMid:{value:new THREE.Color().setRGB(1,1,1)},uTHi:{value:new THREE.Color().setRGB(1,1,1)},uTLift:{value:new THREE.Color(0,0,0)},uKey:{value:new THREE.Vector4(.3,.8,.5,0)}}; { const k=EVE, n=smooth(.55,.95,T), s=(o,a,b)=>o.value.setRGB(...a.map((v,i)=>lerp(1,lerp(v,b[i],n),k))); s(IN_.uTSh,[.52,.38,.40],[.24,.19,.24]); s(IN_.uTMid,[.86,.64,.48],[.30,.215,.17]); s(IN_.uTHi,[.82,.64,.46],[.25,.19,.135]); IN_.uKey.value.w=.25*k }
const inside_=new Map(), indoors=o=>{ if(!EVE)return o; o.traverse(m=>{ if(!m.isMesh||!m.material.uniforms?.uTMid)return; let k=inside_.get(m.material); if(!k){ const a=m.material; k=new THREE.ShaderMaterial({side:a.side,transparent:a.transparent,depthWrite:a.depthWrite,vertexColors:a.vertexColors,alphaToCoverage:a.alphaToCoverage,uniforms:{...a.uniforms,...IN_},vertexShader:a.vertexShader,fragmentShader:a.fragmentShader,defines:a.defines}); inside_.set(a,k) } m.material=k }); return o };
/* a paper lantern on a long thread. In daylight it is one more white shape; in the evening it glows */
const POLES=UPRIGHT?[-9.4,-5.6,-1.95,1.95,5.6,9.4]:[-17.5,-10.5,-3.5,3.5,10.5,17.5];
const paper=()=>new THREE.ShaderMaterial({uniforms:u({}),vertexShader:`varying vec3 vN,vV,vO; void main(){ vec4 p=vec4(position,1.); vO=position; vec3 n=normal;
    #ifdef USE_INSTANCING
    p=instanceMatrix*p;
    #endif
    vec4 w=modelMatrix*p; vV=cameraPosition-w.xyz; vN=mat3(modelMatrix)*n; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:WHITE+`varying vec3 vN,vV,vO; void main(){ float f=clamp(dot(normalize(vN),normalize(vV)),0.,1.), rib=smoothstep(.0,.16,abs(fract(vO.y*4.5)-.5)); vec3 c=mix(vec3(1.,.50,.17),vec3(1.,.90,.66),smoothstep(.05,.95,f+.10*vO.y))*(.90+.10*rib); gl_FragColor=vec4(mix(vec3(.9),min(c*1.12,vec3(1.)),eve),1.);
    #include <colorspace_fragment>
  }`});
const halo=()=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:u({}),vertexShader:`varying vec2 vU; varying float vD; void main(){ vU=uv*2.-1.; vec4 v=viewMatrix*modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.); vD=-v.z; v.xy+=position.xy*length(instanceMatrix[0].xyz); v.z+=.3; gl_Position=projectionMatrix*v; }`,fragmentShader:`uniform float eve; varying vec2 vU; varying float vD; void main(){ float r=length(vU), a=pow(max(0.,1.-r),2.6)*smoothstep(.6,2.5,vD); gl_FragColor=vec4(vec3(1.,.50,.18)*a*eve*.42,1.); }`});
function hangLanterns(list,G){ if(!EVE||!list.length)return; const S=new THREE.InstancedMesh(new THREE.SphereGeometry(1,28,18),paper(),list.length), C=new THREE.InstancedMesh(new THREE.CylinderGeometry(.006,.006,1,5),new THREE.MeshBasicMaterial({color:T>.6?'#3a2c2c':'#8a6a60'}),list.length), H=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),halo(),list.length), m=new THREE.Matrix4(), q=new THREE.Quaternion();
  list.forEach(([x,y,z,r,top],i)=>{ S.setMatrixAt(i,m.compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(r,r*.86,r))); C.setMatrixAt(i,m.compose(new THREE.Vector3(x,(y+top)/2,z),q,new THREE.Vector3(1,top-y,1))); H.setMatrixAt(i,m.compose(new THREE.Vector3(x,y,z),q,new THREE.Vector3(r*9,r*9,r*9))) }); H.renderOrder=29; for(const o of[S,C,H]){ o.computeBoundingSphere(); G.add(o) } }
/* a round white table with a bonsai on it, for the middle of the hall */
export function planter(kind,q,mat,k=1){ const G=new THREE.Group(), lathe=(p,e)=>new THREE.Mesh(constE(new THREE.LatheGeometry(p.map(a=>new THREE.Vector2(...a)),48),e),mat);
  if(k===1){ G.add(lathe([[0,.30],[.86,.30],[.93,.287],[.95,.26],[.93,.225],[.78,.17],[.62,.09],[.60,0]].reverse(),(x,y,z)=>y>.5?1.25:y<-.2?.30:.62)); const s=new THREE.Mesh(new THREE.CircleGeometry(1.7,40).rotateX(-PI/2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,fragmentShader:`varying vec2 p; void main(){ gl_FragColor=vec4(.20,.25,.34,.50*pow(1.-smoothstep(.45,1.65,length(p)),1.6)); }`})); s.position.y=.004; s.renderOrder=3; G.add(s) }
  const y=k===1?.30:0, b=k===1?1:.62; const pot=lathe([[0,.13],[.30,.13],[.33,.155],[.36,.155],[.37,.13],[.33,.02],[.30,0]].reverse(),(x,y,z)=>y>.5?1.2:y<-.2?.35:.75); pot.position.y=y; pot.scale.set(b*1.1,b,b*.85); G.add(pot); const moss=new THREE.Mesh(new THREE.SphereGeometry(.31,24,8,0,PI*2,0,PI/2),painted({hi:PAL.grassHi,lit:PAL.grassLit,mid:PAL.grassMid,shade:PAL.grassShade,brush:.9})); moss.scale.set(b*1.1,b*.16,b*.85); moss.position.y=y+.13*b; G.add(indoors(moss));
  const t=kind==='cherry'?trees.sakura(q):trees.bonsai(kind,q); { const h=new THREE.Box3().setFromObject(t).max.y; t.scale.setScalar(.97*b/h) } t.position.y=y+.15*b; G.add(indoors(t)); return G }   // whatever tree it is, it ends well below your eyes, so the round window stays clear

/* a slim white stand for a small tree and a plain white bench */
const stand=mat=>{ const G=new THREE.Group(); G.add(new THREE.Mesh(constE(new THREE.LatheGeometry([[0,.62],[.27,.62],[.295,.605],[.295,.575],[.25,.55],[.155,.44],[.135,.28],[.17,.09],[.25,.03],[.26,0]].reverse().map(a=>new THREE.Vector2(...a)),40),(x,y,z)=>y>.5?1.2:y<-.2?.34:.66),mat)); return G };
const bench=(w,mat)=>{ const s=new THREE.Shape(), a=.62, b=.44, t=.09; s.moveTo(-w/2+a*.55,0); s.quadraticCurveTo(-w/2+a*.35,b-t,-w/2,b-t*.6); s.quadraticCurveTo(-w/2,b,-w/2+.10,b); s.lineTo(w/2-.10,b); s.quadraticCurveTo(w/2,b,w/2,b-t*.6); s.quadraticCurveTo(w/2-a*.35,b-t,w/2-a*.55,0); s.lineTo(w/2-a*1.0,0); s.quadraticCurveTo(w/2-a*.9,b-t,w/2-a*1.7,b-t); s.lineTo(-w/2+a*1.7,b-t); s.quadraticCurveTo(-w/2+a*.9,b-t,-w/2+a,0); const g=new THREE.ExtrudeGeometry(s,{depth:.46,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelSegments:2,curveSegments:14}); g.translate(0,0,-.23); return new THREE.Mesh(constE(g,(x,y,z)=>y>.5?1.25:y<-.4?.24:.60),mat) };

/* ---------- where each picture hangs in a side hall ---------- */
const size=a=>{const h=1.80*Math.pow(a,-.32);return[h*a,h]};
export function hangPictures(list){ const it=list.map((p,i)=>{const[w,h]=size(p.w/p.h);return{p,i,w,h,slot:w+.95}}), total=it.reduce((s,o)=>s+o.slot,0), walls=[[],[]]; let run=0; for(const o of it){ const k=run+o.slot*.5<=total/2||!walls[0].length?0:1; walls[k].push(o); run+=o.slot }
  const len=k=>walls[k].reduce((s,o)=>s+o.slot,0), D=Math.max(len(0),len(1)), L=Math.ceil((D+4.2)/SB)*SB;
  walls.forEach((A,k)=>{ const add=(D-len(k))/Math.max(1,A.length); let d=1.6; (k?[...A].reverse():A).forEach(o=>{o.d=d+(o.slot+add)/2;o.side=k?1:-1;d+=o.slot+add}) }); return {items:it,L,y:1.66} }
let bar_,wash_; const barM=()=>bar_=bar_||new THREE.MeshBasicMaterial({color:'#ffe3b0'}), washM=()=>wash_=wash_||new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:u({}),vertexShader:`varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,fragmentShader:`uniform float eve; varying vec2 vU; void main(){ float x=abs(vU.x*2.-1.), y=1.-vU.y, a=smoothstep(1.,.25,x)*smoothstep(0.,.10,y)*exp(-y*2.1)*smoothstep(1.,.7,y); gl_FragColor=vec4(vec3(1.,.62,.30)*a*eve*.40,1.); }`});
/* a picture in a plain white box frame. Its back is at z = 0, facing +z */
function hung(w,h,mat,m=.10){ const G=new THREE.Group(), f=.028, W=w+2*m+2*f, H=h+2*m+2*f, d=.055; const add=(a,b,c,x,y,z)=>{const g=constE(new THREE.BoxGeometry(a,b,c),(nx,ny,nz)=>nz>.5?1.0:ny>.5?1.25:ny<-.5?.26:.52),k=new THREE.Mesh(g,mat);k.position.set(x,y,z);G.add(k)};
  for(const s of[-1,1]){ add(f,H,d,s*(W-f)/2,0,d/2); add(W-2*f,f,d,0,s*(H-f)/2,d/2) } const bg=constE(new THREE.PlaneGeometry(W-2*f,H-2*f),()=>1.12), b=new THREE.Mesh(bg,mat); b.position.z=.034; G.add(b);
  const sm=shadeMat(), pad=.5, s=new THREE.Mesh(new THREE.PlaneGeometry(W+2*pad,H+2*pad),sm); sm.uniforms.uS.value.set(W/2,H/2,W/2+pad,H/2+pad); s.position.z=.006; s.renderOrder=2; G.add(s);
  if(EVE){ /* a slim lamp over the frame, and what it throws on the wall */ const bar=new THREE.Mesh(new THREE.BoxGeometry(Math.min(.8,w*.5),.018,.03),barM()); bar.position.set(0,H/2+.10,.15); G.add(bar); const a=new THREE.Mesh(new THREE.PlaneGeometry(W+1.1,H+1.0),washM()); a.position.set(0,.06,.008); a.renderOrder=3; G.add(a) }
  const p=new THREE.Mesh(new THREE.PlaneGeometry(1,1),photoMaterial()); p.scale.set(w,h,1); p.position.z=.038; G.add(p); return {G,p} }

/* ---------- names ---------- */
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
/* a name in real letters: only the ink, no board behind it. It faces +z, stands on y = 0 and starts at x = 0 (dir 1) or ends there (dir -1) */
const GLOW=false, DUSK=T>.36;   // from sunset on the lanterns light the walls, and the names are dark against them
const FONT=(z,K)=>`500 ${z*K}px ${SERIF}`; let ruler; const wide=(name,z)=>{ ruler=ruler||canvas(4,4)[1]; ruler.font=FONT(1,100); return ruler.measureText(name).width/100*z };
function letters(name,z,mat){ const K=z>.3?260:340, w=wide(name,z)+.06, h=z*1.36, [c,g]=canvas(Math.ceil(w*K),Math.ceil(h*K)); g.font=FONT(z,K); g.textBaseline='alphabetic'; if(GLOW){ g.fillStyle=g.shadowColor='#000'; g.shadowBlur=z*K*.26; g.globalAlpha=.85; for(let i=0;i<2;i++)g.fillText(name,.03*K,(h-z*.30)*K); g.globalAlpha=1; g.shadowBlur=0; g.fillStyle='#fff' } else g.fillStyle='#000'; g.fillText(name,.03*K,(h-z*.30)*K); const t=new THREE.CanvasTexture(c); t.anisotropy=8;
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{map:{value:t},ink:{value:new THREE.Color(GLOW?'#fff0d2':DUSK?(T>.6?'#1c0f1a':'#35202c'):INK)},glow:{value:GLOW?1:0}},vertexShader:'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform sampler2D map; uniform vec3 ink; uniform float glow; varying vec2 u; void main(){ vec4 t=texture2D(map,u,-.6); float a=t.a; if(a<.01)discard; gl_FragColor=vec4(mix(ink,mix(vec3(.035,.018,.022),ink,t.r),glow),a);
    #include <colorspace_fragment>
  }`}); const G=new THREE.Group(); for(const s of[1,-1]){ const p=new THREE.Mesh(new THREE.PlaneGeometry(w,h),m); p.position.set(0,h/2-z*.30,s*.012); if(s<0)p.rotation.y=PI; p.renderOrder=31; G.add(p) } G.w=w; return G }
/* a slim rib, thick where it grows out of the building and fine at its tip */
function rib(pts,r0,r1,mat,seg=40){ const cu=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)),false,'centripetal'), g=new THREE.TubeGeometry(cu,seg,1,10,false), p=g.attributes.position, n=g.attributes.normal, c=new THREE.Vector3(); for(let j=0;j<=seg;j++){ cu.getPointAt(j/seg,c); const r=lerp(r0,r1,Math.pow(j/seg,.7)); for(let i=0;i<=10;i++){ const k=j*11+i; p.setXYZ(k,c.x+n.getX(k)*r,c.y+n.getY(k)*r*.8,c.z+n.getZ(k)*r*1.25) } } return new THREE.Mesh(constE(g,(x,y,z)=>y>.4?1.05:y<-.4?.34:.62),mat) }
const bead=(r,x,y,z=0)=>{ const m=indoors(new THREE.Mesh(new THREE.SphereGeometry(r,20,14),painted({hi:'#ffb39c',lit:'#f08a70',mid:'#e8745a',shade:'#c4543f',brush:.5,receive:false}))); m.position.set(x,y,z); return m };
/* the name of a side hall: a fine branch grows out of the column beside its doorway and carries the letters. The coral bead at its root is on the side you turn to. All names are the same size */
function branch(name,sd,mat,small){ const G=new THREE.Group(), z=small?.25:.28, X0=4.66, X1=small?3.80:4.22, w=wide(name,z)+.06, x2=X1-w-.10, y=3.02;
  G.add(rib([[sd*X0,y-.62,0],[sd*(X0-.05),y-.30,0],[sd*(X1+.10),y-.05,0],[sd*(X1-.25),y,0],[sd*(X1-w*.6),y+.012,0],[sd*x2,y,0]],.040,.013,mat)); G.add(bead(.030,sd*x2,y)); const t=letters(name,z,mat); t.position.set(sd*(X1-w/2),y+.092,0); G.add(t);
  const hit=new THREE.Mesh(new THREE.PlaneGeometry(w+.5,.75),new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide})); hit.position.set(sd*(X1-w/2),y+.1,0); G.add(hit); G.hit=hit; return G }
/* the station's own name on the platform: the same rib, bent over like a hoop, with the word standing on a rail */
function hoop(name,mat){ const G=new THREE.Group(), z=.46, w=wide(name,z)+.06, X=w/2+.34, Y=2.35, a=.34, P=[[-X,0,0],[-X,Y-a-.3,0],[-X,Y-a,0],[-X+a*.3,Y-a*.3,0],[-X+a,Y,0],[0,Y+.03,0],[X-a,Y,0],[X-a*.3,Y-a*.3,0],[X,Y-a,0],[X,Y-a-.3,0],[X,0,0]]; G.add(rib(P,.034,.034,mat,90)); G.add(rib([[-X,1.52,0],[0,1.52,0],[X,1.52,0]],.018,.018,mat,8)); const t=letters(name,z,mat); t.position.set(0,1.60,0); G.add(t); G.add(bead(.04,X,1.52)); return G }

/* ---------- everything together ---------- */
export async function createHall({cats,q,small,nap}){ const F=document.getElementById('fonts'); if(F&&F.media!=='all')await Promise.race([new Promise(r=>{F.addEventListener('load',r,{once:true});F.addEventListener('error',r,{once:true})}),new Promise(r=>setTimeout(r,3000))]);   // the names are cut from the page's own letters
  await Promise.all([document.fonts.load(`500 60px ${SERIF}`,'Photography'),document.fonts.ready]);
  if(small||innerWidth<innerHeight)PLAT.z=11; const G=new THREE.Group(), rows=Math.ceil(cats.length/2), bays=rows*4+1, L=bays*BAY, wings=[],hits=[],pics=[], mat=whiteMat(), glass=outsideMat(), fm=floorMat(), floor=new THREE.Group(); I.end.value=-L; const mid=k=>-(k+.5)*BAY, list=n=>[...Array(n).keys()];
  row('fan',list(bays+1).map(k=>-k*BAY),mat,G); await nap();
  const kind=(k,s)=>{ const r=k>>2,t=k%4; return r<rows&&t===1&&cats[r*2+(s>0?1:0)]?'door':t===2&&r<rows?'plain':'window' };
  for(const s of[1,-1])for(const t of['door','plain','window']){ const zs=list(bays).filter(k=>kind(k,s)===t).map(mid); if(!zs.length)continue; const m=new THREE.InstancedMesh(piece(t),mat,zs.length); zs.forEach((z,i)=>m.setMatrixAt(i,M4.makeTranslation(0,0,z))); m.scale.x=s; m.computeBoundingSphere(); G.add(m) } await nap();
  // half a bay more of wall and floor, as far as the platform and no further
  for(const s of[1,-1]){ const m=new THREE.Mesh(piece('plain'),mat); m.position.z=BAY/4; m.scale.set(s,1,.5); G.add(m) } for(const s of PLAT.z>8?[1,-1]:[1]){ const m=new THREE.Mesh(piece('floorBay'),fm); m.position.z=BAY/4; m.scale.set(s,1,.5); floor.add(m) }
  row('floorBay',list(bays).map(mid),fm,floor);
  const end=new THREE.Mesh(piece('hallEnd'),mat); end.position.z=-L; G.add(end); await nap();
  // the platform: the same bays again, running left and right of the way in
  const fr=new THREE.Mesh(piece('front'),mat); fr.position.z=FRONT; G.add(fr);
  for(const s of[1,-1]){ const P=new THREE.Group(); P.position.set(s*7,0,FRONT+WX); P.rotation.y=PI/2; const n=4; /* local +x -> world -z */ row('fan',list(n+1).map(k=>s*k*BAY),mat,P,true)[1].visible=false; const w=row('window',list(n).map(k=>s*(k+.5)*BAY),mat,P,true); w[1].visible=false; G.add(P) }
  { /* on a phone you see where the hall's floor ends, so the platform starts just there, in the same light */ const up=PLAT.z>8, z0=up?FRONT-.02:0, zc=(PLAT.z+z0)/2, rim=[]; if(up){ const f=piece('floorBay').attributes ?? piece('floorBay').geometry.attributes; for(let i=0;i<f.position.count;i++)if(f.position.getZ(i)>FRONT-.01)rim.push([Math.abs(f.position.getX(i)),f.aE.getX(i)]); rim.sort((a,b)=>a[0]-b[0]) }
    const lit=x=>{ let i=1; while(i<rim.length-1&&rim[i][0]<x)i++; const a=rim[i-1],b=rim[i]; return lerp(a[1],b[1],clamp((x-a[0])/Math.max(1e-6,b[0]-a[0]))) };
    const pf=new THREE.Mesh(constE(new THREE.PlaneGeometry(PLAT.x*2,PLAT.z-z0,up?84:40,16).rotateX(-PI/2),()=>1.15),fm); { const g=pf.geometry,p=g.attributes.position,e=g.attributes.aE; for(let i=0;i<p.count;i++){ const z=p.getZ(i)+zc, was=lerp(1.60,1.22,smooth(1.8,8.5,z))*lerp(.86,1,Math.exp(-((p.getX(i)/9)**2))); e.setX(i,rim.length>1?lerp(lit(Math.abs(p.getX(i))),was,smooth(FRONT+.1,6.5,z)):was) } } pf.position.set(0,up?-.001:-.004,zc); floor.add(pf); const edge=new THREE.Mesh(constE(new THREE.BoxGeometry(PLAT.x*2,.5,.12),(x,y,z)=>y>.5?1.3:.5),mat); edge.position.set(0,-.245,PLAT.z); G.add(edge) }
  for(const s of[-1,1]){ const b=hoop('Train Station',mat); b.position.set(s*9.2,0,FRONT+.9); G.add(b) }
  { const b=new THREE.Mesh(new THREE.PlaneGeometry(PLAT.x-WX,12),glass); b.rotation.y=PI; for(const s of[-1,1]){ const c=b.clone(); c.position.set(s*(WX+.42+(PLAT.x-WX)/2),5.4,FRONT-.5); G.add(c)
      let z=FRONT-.5; for(let j=0;j<=rows;j++){ const has=cats[j*2+(s>0?1:0)], z2=j<rows&&has?DOOR-j*MOD+HALF+.16:-L-1; if(z-z2>.1){ const d=new THREE.Mesh(new THREE.PlaneGeometry(z-z2,12),glass); d.rotation.y=s*PI/2; d.position.set(s*(WX+.42),5.4,(z+z2)/2); G.add(d) } if(!(j<rows&&has))break; z=z2-2*(HALF+.16) } } }   // the platform's wall and the great hall's, from the garden side
  await nap();
  await due('atlas');
  { /* the platform: plain benches between slim lamps, and nothing in the way to the doors */ const up=PLAT.z>8, poleY=PY+.27; for(const x of POLES){ const g=new THREE.LatheGeometry([[0,0],[.17,0],[.17,.035],[.06,.09],[.036,.30],[.030,poleY-.62],[.0,poleY-.60]].map(a=>new THREE.Vector2(...a)),20), sd=Math.sign(x), X=x+sd*.42; const p=new THREE.Mesh(constE(g,(a,y,b)=>y>.5?1.2:.60),mat); p.position.set(X,0,PZ); G.add(p); const n=rib([[X,poleY-.64,PZ],[X,poleY-.30,PZ],[X-sd*.10,poleY-.05,PZ],[x+sd*.10,poleY,PZ],[x,poleY-.03,PZ]],.030,.016,mat,28); G.add(n); if(!EVE){ const l=new THREE.Mesh(constE(new THREE.SphereGeometry(.21,28,18),(a,y,b)=>1.75+.35*y),mat); l.position.set(x,PY,PZ); G.add(l) } }
    for(const s of[-1,1])for(const x of up?[3.35,8.2]:[5.05,8.8]){ const b=bench(2.0,mat); b.position.set(s*x,0,PZ-.05); G.add(b) } }
  await nap();
  for(let i=0;i<cats.length;i++){ const c=cats[i], sd=i%2?1:-1, z=-(i>>1)*MOD+DOOR, plan=hangPictures(c.photos), o=new THREE.Group(), n=Math.round(plan.L/SB); o.position.set(sd*SX,0,z); o.rotation.y=-sd*PI/2; G.add(o);
    const wing={i,id:c.id,name:c.name,side:sd,z,o,L:plan.L,plan,pics:[]}; wings.push(wing); const zs=list(n).map(k=>-(k+.5)*SB); row('side',zs,mat,o); const F=new THREE.Group(); F.position.copy(o.position);F.rotation.copy(o.rotation);row('floorSide',zs,fm,F);floor.add(F);wing.floor=F;
    const se=new THREE.Mesh(piece('sideEnd'),mat); se.position.z=-plan.L; o.add(se); o.add(new THREE.Mesh(piece('sideIn'),mat));
    { const sill=new THREE.Mesh(constE(new THREE.PlaneGeometry(2.56,SX-WX).rotateX(-PI/2),()=>1.3),fm); sill.position.set(0,-.002,(SX-WX)/2); F.add(sill) }
    for(const it of plan.items){ const{G:h,p}=hung(it.w,it.h,mat); h.position.set(it.side*HALF,plan.y,-it.d); h.rotation.y=-it.side*PI/2; o.add(h); const e={kind:'photo',m:p,wing,i:it.i,p:it.p,w:it.w,h:it.h,d:it.d,side:it.side}; p.userData.hit=e; wing.pics.push(e); hits.push(p); pics.push(e) }
    const s=branch(c.name,sd,mat,small); s.position.z=z+BAY/2; G.add(s); s.hit.userData.hit={kind:'door',wing}; hits.push(s.hit);
    const way=new THREE.Mesh(new THREE.PlaneGeometry(2.6,3.7),new THREE.MeshBasicMaterial({visible:false})); way.position.set(sd*(WX+.05),1.85,z); way.rotation.y=-sd*PI/2; way.userData.hit={kind:'door',wing}; hits.push(way); G.add(way);
    { const b=planter(i%3===1?'cherry':i,q,mat,.62); b.position.set(.62,.46,-plan.L+.95); b.rotation.y=i*1.3; o.add(b); /* and one in each corner you look into on the way round and out, where no picture hangs */ [[plan.L-1.95,i%3===1?i:'cherry'],[1.05,i%3===1?'cherry':i+1]].forEach(([d,k],n)=>{ if(plan.items.some(it=>it.side>0&&Math.abs(it.d-d)<it.w/2+.55))return; const e=planter(k,q,mat,.62); e.position.y=.62; e.rotation.y=i*2.2+n; const S=stand(mat); S.add(e); S.position.set(HALF-.74,0,-d); o.add(S) }) }
    { /* the hall's name in raised letters on the bare stretch you face as you turn round */ const far=Math.max(...plan.items.filter(t=>t.side>0).map(t=>t.d+t.w/2+.16),0), room=plan.L-.35-far, z1=Math.min(.42,.42*(room-.7)/wide(c.name,.42)); if(z1>.2){ const t=letters(c.name,z1,mat), x=(far+plan.L-.35)/2; t.position.set(HALF-.02,1.78,-x); t.rotation.y=-PI/2; o.add(t) } }
    // its outer walls are painted with the view behind them, so from a window next door they are not there
    for(const e of[-1,1]){ const x=new THREE.Mesh(new THREE.PlaneGeometry(1.0,9),glass); x.rotation.y=-sd*PI/2; x.position.set(sd*(WX+.42),4.5-.6,z+e*(HALF+.16-.5)); G.add(x); const y=new THREE.Mesh(new THREE.PlaneGeometry(plan.L+SX-WX-.42,9),glass); y.rotation.y=e>0?PI/2:-PI/2; y.position.set(e*(HALF+.16),4.5-.6,-(plan.L-(SX-WX-.42))/2); o.add(y) }
    { const w=1.5,h=2.25,{G:k,p}=hung(w,h,mat,.12); k.position.set(sd*WX,2.02,z-BAY); k.rotation.y=-sd*PI/2; G.add(k); p.userData.hit={kind:'cover',wing}; hits.push(p); wing.cover={m:p,p:c.cover,w,h,crop:true} } await nap() }
  // three bonsai down the middle. swerve: how the path bends round them
  const pots=list(rows).map(j=>-(j*MOD+BAY*3)); pots.forEach((z,j)=>{ const b=planter(j%2?'cherry':j,q,mat); b.position.z=z; b.rotation.y=j*2.1+.4; G.add(b) }); const swerve=(x,z)=>{ pots.forEach((p,j)=>{ const d=(z-p)/(z<p&&j===pots.length-1?1.15:2.3), k=Math.exp(-d*d); x+=(j%2?-1:1)*1.75*k*Math.max(0,1-Math.abs(x)/2) }); return x };
  { const top=x=>{ let y=5; while(y<CROWN&&outline(y)>x)y+=.05; return y }, A=[], hi=top(LX); for(let z=0;z>-L+3;z-=7)for(const s of[-1,1])A.push([s*LX,LY,z,.25,hi]); for(const x of POLES)A.push([x,PY,PZ,.21,PY+.24]); hangLanterns(A,G); for(const w of wings){ const a=[]; for(let d=1.8;d<w.L-1;d+=STEP)a.push([w.side*(SX+d),SY,w.z,.15,4.55]); w.lamps=new THREE.Group(); hangLanterns(a,w.lamps); G.add(w.lamps) } }
  const beams=shafts(L); G.add(beams); if(rayHour(T)>.01){ /* and one clear beam, from the skylight across the hall */ const D=I.sunD.value, top=CROWN-.2, S_=[[8,1,.9]].filter(b=>b[0]<L-4).map(([z,w,k])=>[-D.x/D.y*top,-z-D.z/D.y*top,w,k]);
    G.add(sunRays(S_,{sun:D,near:[2.5,6],pale:.6,top})) } G.add(floor); return {beams,swerve,o:G,W:SX-.35,L,wings,hits,pics,floor,fm,mat} }

/* ---------- the world outside: see outside.js ---------- */
export const createOutside=o=>outside({...o,at:{MOD,DOOR,WX,SX,PLAT}});
