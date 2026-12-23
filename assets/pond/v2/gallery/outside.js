/* What lies outside the gallery: a garden on a hill above a mountain lake.
   The far country (the homepage's own hills, forests, snow mountains and sky, set round a lake) is painted ONCE while the page loads, all the way round, and then only looked up by the
   direction you look in. So every window shows a real view, the outer walls of the side halls can be painted with it and disappear, and it costs next to nothing to draw.
   Behind a round window the country is in layers, each at its own distance (sky, mountains, wooded shore), over a real sheet of water. They are looked up along your line of sight, so they slide past one another as you walk. */
import { THREE, U, PAL, GLSL, uniforms, rng, clamp } from '../kit.js';
import { skyDome, distance, cloudTextures } from '../parts/distance.js';
import * as trees from '../parts/trees.js'; import { torii } from '../parts/village.js';
const PI=Math.PI, N=16, T=Math.tan(PI/N), V0=-.62, V1=1.30, LEVEL=6, HIGH=20, PL={x:1.25,v0:-.14,v1:[1.5,1.1,.42]}, C=c=>({value:new THREE.Color(c)});
export const LAWN=-.55, LOW=-1.3;   // the garden beside the hall, and the ground in front of the platform
const O={ tP:{value:null}, uCell:{value:new THREE.Vector2(1,1)}, uBox:{value:new THREE.Vector4(24,60,60,5.4)}, gHi:C(PAL.grassHi), gLit:C(PAL.grassLit), gMid:C(PAL.grassMid), gSh:C(PAL.grassShade), uPx:{value:.001} };   // uBox: how far the lawn reaches sideways, back, forward; where the platform ends
const DEC=`vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }`;
/* the whole outside, for one line of sight */
const OUT=DEC+`uniform sampler2D tP; uniform vec2 uCell; uniform vec4 uBox; uniform vec3 gHi,gLit,gMid,gSh;
  vec3 far_(vec3 d){ float h=length(d.xz), a=atan(d.x,-d.z)*${(N/2/PI).toFixed(6)}, i=floor(a+.5), g=(a-i)*${(2*PI/N).toFixed(6)}; i=mod(i,${N}.);
    vec2 q=vec2(tan(g)*${(.5/T).toFixed(6)}+.5,(d.y/max(h*cos(g),1e-3)-(${V0}))*${(1/(V1-V0)).toFixed(6)}); q=clamp(q,.5/uCell,1.-.5/uCell); return lin(textureLod(tP,(vec2(mod(i,8.),floor(i/8.))+q)*vec2(.125,.5),0.).rgb); }
  vec3 outside(vec3 o,vec3 d){ vec3 c=far_(d); if(d.y>=-.012||o.y<-.2)return c; vec3 p=o+d*((${LAWN}-o.y)/d.y); if(p.z>uBox.w)p=o+d*((${LOW}-o.y)/d.y);
    vec2 w=p.xz; float n=vnoise(w*.35)-.5, e=max(max(abs(w.x)-uBox.x,-w.y-uBox.y),w.y-uBox.z)+n*2.2; if(e>0.)return c; float k=length(w-o.xz);
    float b=fbm2(w*vec2(.30,.55)), s=vnoise(w*vec2(2.1,5.))-.5, l=b+s*.16*(1.-smoothstep(14.,30.,k)); vec3 g=mix(gSh,gMid,smoothstep(.22,.30,l)); g=mix(g,gLit,smoothstep(.40,.46,l)); g=mix(g,gHi,smoothstep(.60,.66,l)*.75);
    g=mix(g,gHi,smoothstep(-1.1,-.1,e)*.55); return g; }`;
export const outsideMat=(o={})=>new THREE.ShaderMaterial({ side:o.side??THREE.FrontSide, depthWrite:!o.sky, uniforms:uniforms(O), vertexShader:`varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; ${o.sky?'gl_Position.z=gl_Position.w*.99999;':''} }`,
  fragmentShader:GLSL+OUT+`varying vec3 vW; void main(){ gl_FragColor=vec4(outside(cameraPosition,normalize(vW-cameraPosition)),1.);
    #include <colorspace_fragment>
  }` });

/* ---------- the far country, built only to be painted ---------- */
function country(q){ const S=new THREE.Scene(), far=distance(q), [land,groves,ranges,pk2,pk,sl]=far.children, junk=[far]; const sky=skyDome(q); sky.renderOrder=20; S.add(sky);
  land.material.fragmentShader=land.material.fragmentShader.replaceAll('step(vW.z,-59.)','0.');   // the lake covers the river
  { const p=land.geometry.attributes.position,i=land.geometry.index.array,k=[]; for(let j=0;j<i.length;j+=3)if(p.getZ(i[j])<-62&&p.getZ(i[j])>-452)k.push(i[j],i[j+1],i[j+2]); land.geometry.setIndex(k) }
  // the forests are flat cut-outs that know their own place, so each quarter gets its own list
  { const g=groves.geometry,a=g.attributes.aP.array,b=g.attributes.aQ.array,e=g.attributes.aE.array,A=[],B=[],E=[]; for(let k=0;k<4;k++)for(let i=0;i<e.length;i++){ const x=a[i*4],y=a[i*4+1],z=a[i*4+2],w=a[i*4+3]; if(y+w*.1<LEVEL+.4||z<-445)continue; const[c,s]=[[1,0],[0,1],[-1,0],[0,-1]][k]; A.push(x*c-z*s,y,x*s+z*c,w);B.push(b[i*4],b[i*4+1],b[i*4+2],b[i*4+3]);E.push(k?0:e[i]) }
    g.setAttribute('aP',new THREE.InstancedBufferAttribute(new Float32Array(A),4));g.setAttribute('aQ',new THREE.InstancedBufferAttribute(new Float32Array(B),4));g.setAttribute('aE',new THREE.InstancedBufferAttribute(new Float32Array(E),1));g.instanceCount=E.length; groves.renderOrder=2; S.add(groves) }
  const P1=[-86,-640],P2=[232,-800], stand=(G,src,P,X,Z,s,snow,m=1)=>{ const o=new THREE.Mesh(src.geometry,src.material.clone()); o.material.uniforms.uSnow.value=snow; o.scale.set(s*m,s,s); o.position.set(X-P[0]*s*m,-4,Z-P[1]*s); G.add(o) };
  const quarter=k=>{ const G=new THREE.Group(); G.rotation.y=-k*PI/2; G.add(new THREE.Mesh(land.geometry,land.material),new THREE.Mesh(ranges.geometry,ranges.material)); for(const c of sl.children){const m=new THREE.Mesh(c.geometry,c.material);m.position.copy(c.position);m.scale.copy(c.scale);m.renderOrder=c.renderOrder<0?21+(c.renderOrder+60)*.01:c.renderOrder+22;G.add(m)} S.add(G); return G };   // k: 0 ahead, 1 right, 2 behind, 3 left
  { const G=quarter(0); stand(G,pk,P1,0,-770,1.95,76); stand(G,pk2,P2,360,-800,1.05,96); stand(G,pk2,P2,-420,-840,.95,92,-1) }
  { const G=quarter(1); stand(G,pk2,P2,-30,-700,1.12,96); stand(G,pk,P1,330,-760,1.05,58,-1) }
  { const G=quarter(2); stand(G,pk,P1,-60,-760,1.15,64,-1) }
  { const G=quarter(3); stand(G,pk,P1,20,-700,1.2,60,-1); stand(G,pk2,P2,-340,-800,1.05,92) }
  const water=new THREE.Mesh(new THREE.CircleGeometry(1400,64).rotateX(-PI/2),new THREE.ShaderMaterial({uniforms:uniforms({tR:{value:null},mR:{value:new THREE.Matrix4()},c0:C('#3f9fd0'),c1:C('#8fd3ea'),c2:C('#eafaf6')}),vertexShader:`varying vec3 vW; varying vec4 vR; uniform mat4 mR; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vR=mR*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:GLSL+`varying vec3 vW; varying vec4 vR; uniform sampler2D tR; uniform vec3 c0,c1,c2; void main(){ vec3 V=cameraPosition-vW; float d=length(V), f=1.+d*.012, s=vnoise(vW.xz*vec2(.06,.30)/f)-.5, s2=vnoise(vW.xz*vec2(.16,1.1)/f+7.)-.5; vec2 q=vR.xy/vR.w; q.x+=s2*.006; q.y+=s*.022+s2*.010; vec3 r=texture2D(tR,q).rgb*.5+texture2D(tR,q+vec2(0.,.012)).rgb*.25+texture2D(tR,q-vec2(0.,.012)).rgb*.25;
      float k=1.-clamp(V.y/d,0.,1.), fr=mix(.30,.86,pow(k,3.)); vec3 c=mix(mix(c0,c1,smoothstep(40.,320.,d)),r,fr); c=mix(c,c2,smoothstep(.30,.36,s+s2*.35)*.35*smoothstep(60.,200.,d)*(1.-smoothstep(200.,330.,d))); gl_FragColor=vec4(c,.5); }`})); water.position.y=LEVEL; water.renderOrder=1; S.add(water);
  
  const tall=[]; { const CT=cloudTextures(q), like=sl.children[0].material, pl=new THREE.PlaneGeometry(1,1).translate(0,.5,0); for(const[k,i,x,w,flip]of[[0,1,-430,560,1],[0,0,500,600,-1],[0,3,60,760,1],[0,4,-130,250,1],[1,0,-300,520,1],[1,3,260,600,-1],[3,1,320,520,-1],[3,2,-240,620,1]]){ const t=CT[i], m=like.clone(); m.uniforms.map.value=t.tex; const c=new THREE.Mesh(pl,m), G=new THREE.Group(); G.rotation.y=-k*PI/2; c.position.set(x,i===4?300:-14,-1150); c.scale.set(w*flip,w/t.aspect,1); m.side=THREE.DoubleSide; c.renderOrder=23; G.add(c); S.add(G); tall.push(c) } }
  const kinds=[[],[],[]]; S.traverse(o=>{ if(!o.isMesh)return; const m=o.material; if(o===sky||tall.includes(o)||sl.children.some(c=>c.material===m))kinds[0].push(o); else if(o.geometry===pk.geometry||o.geometry===pk2.geometry)kinds[1].push(o); else kinds[2].push(o) });
  const only=k=>{ kinds.forEach((a,i)=>a.forEach(o=>{o.visible=k==null||i===k})); for(const o of tall)o.visible=k===0 };   // 0 sky and clouds, 1 mountains, 2 the rest
  return {S,sky,water,junk,only} }

/* paints it: sixteen narrow pictures all the way round, and three wide layers for each of the three ways the round windows face */
async function paint(R,q,nap){ const K=q>.7?1:.62, S=country(Math.max(q,.75)), cw=Math.round(2*T*660*K/8)*8, ch=Math.round((V1-V0)*660*K/8)*8, lin={type:THREE.HalfFloatType,minFilter:THREE.LinearFilter};
  const pw=PL.x*2*700*K, rt=(w,h,o)=>new THREE.WebGLRenderTarget(w,h,o); const atlas=rt(cw*8,ch*2,{depthBuffer:false,minFilter:THREE.LinearFilter}), an=Math.min(8,R.capabilities.getMaxAnisotropy()), plates=[0,1,3].map(k=>[k,PL.v1.map((v,i)=>{ const f=(k?.55:1)*[.6,1,1][i]; return rt(Math.round(pw*f),Math.round((v-PL.v0)*700*K*f),{depthBuffer:false,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,anisotropy:an,wrapS:i===1?THREE.ClampToEdgeWrapping:THREE.MirroredRepeatWrapping}) })]);
  const cam=new THREE.PerspectiveCamera(), mir=new THREE.PerspectiveCamera(), wu=S.water.material.uniforms, tiny=new THREE.OrthographicCamera(-1,1,1,-1,0,1), copy=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null}},vertexShader:'varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D t; varying vec2 u; void main(){ vec4 c=texture2D(t,u); vec3 l=clamp(c.rgb,0.,1.); l=mix(l*12.92,1.055*pow(l,vec3(1./2.4))-.055,step(.0031308,l)); l=mix(vec3(dot(l,vec3(.3,.5,.2))),l,1.14); l=pow(clamp(l,0.,1.),vec3(1.14)); gl_FragColor=vec4(l,c.a); }'})), cs=new THREE.Scene(); cs.add(copy); copy.frustumCulled=false;
  for(const c of[cam,mir]){c.layers.enableAll();c.matrixWorldAutoUpdate=true} S.S.updateMatrixWorld(true); const keep=[R.autoClear,R.getRenderTarget()]; R.autoClear=true;
  const shot=(yaw,x,v0,v1,w,h,to,ox,oy,layer)=>{ const A=rt(w,h,{...lin,samples:4}), B=rt(w>>1,h>>1,lin); cam.position.set(0,LEVEL+HIGH,0); cam.rotation.set(0,-yaw,0); cam.updateMatrixWorld(); cam.projectionMatrix.makePerspective(-x,x,v1,v0,1,2400); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); mir.position.set(0,LEVEL-HIGH,0); mir.up.set(0,-1,0); mir.lookAt(Math.sin(yaw),LEVEL-HIGH,-Math.cos(yaw)); mir.updateMatrixWorld(); mir.projectionMatrix.copy(cam.projectionMatrix); mir.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    wu.mR.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(mir.projectionMatrix).multiply(mir.matrixWorldInverse); S.only(layer); if(layer==null){ S.water.visible=false; R.setRenderTarget(B);R.render(S.S,mir); S.water.visible=true } wu.tR.value=B.texture; R.setRenderTarget(A);R.render(S.S,cam); copy.material.uniforms.t.value=A.texture; to.viewport.set(ox,oy,w,h); to.scissor.set(ox,oy,w,h); to.scissorTest=true; R.autoClear=false; R.setRenderTarget(to);R.render(cs,tiny); R.autoClear=true; A.dispose();B.dispose() };
  try{ cam.updateProjectionMatrix(); R.setRenderTarget(atlas); await Promise.race([R.compileAsync(S.S,cam),new Promise(r=>setTimeout(r,6000))]) }catch(e){}
  const cc=R.getClearColor(new THREE.Color()), ca=R.getClearAlpha(); R.setClearColor(0,0); for(const[k,ps]of plates){ ps.forEach((p,i)=>shot(k*PI/2,PL.x,PL.v0,PL.v1[i],p.width,p.height,p,0,0,i)); await nap() } R.setClearColor(cc,ca); S.only();
  for(let i=0;i<N;i++){ shot(i*2*PI/N,T,V0,V1,cw,ch,atlas,(i%8)*cw,(i>>3)*ch); if(i%4===3)await nap() }
  R.setRenderTarget(keep[1]); R.autoClear=keep[0]; O.tP.value=atlas.texture; O.uCell.value.set(cw,ch);
  S.S.traverse(o=>{ if(o.isMesh){o.geometry.dispose(); const u=o.material.uniforms; for(const n in u)if(u[n].value?.isTexture&&n==='map')u[n].value.dispose(); o.material.dispose()} }); for(const g of S.junk)g.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()}); copy.material.dispose(); return Object.fromEntries(plates.map(([k,p])=>[k,p.map(t=>t.texture)])) }

/* ---------- everything outside ---------- */
export async function createOutside({hall,q,nap,R,at}){ const {MOD,DOOR,WX,SX}=at, G=new THREE.Group(), B=new THREE.Group(), L=hall.L, r=rng(8), lo=Math.min(q,.6); U.shadeOn.value=0; U.night.value=0; O.uBox.value.set(WX+17,L+30,64,at.PLAT.z);
  const plates=await paint(R,q,nap); const put=(P,o,x,y,z,s=1,ry=0)=>{o.position.set(x,y,z);o.scale.setScalar(s);o.rotation.y=ry;P.add(o);return o};
  const sky=new THREE.Mesh(new THREE.SphereGeometry(900,24,16),outsideMat({sky:1,side:THREE.BackSide})); sky.renderOrder=20; sky.frustumCulled=false; G.add(sky);
  /* what a round window shows. S: how far off you are when you first see it, there f sets how large the mountain is. back: where this sheet hangs (behind everything real out there), deep: how far below your eyes the water lies */
  const picture=(k,{S,f,back,x,cy,R,D,deep,wide})=>{ const F=D.map((d,i)=>f[i]*(S+d)/S), m=new THREE.Mesh(new THREE.PlaneGeometry(wide,wide*.6),new THREE.ShaderMaterial({uniforms:uniforms({t0:{value:plates[k][0]},t1:{value:plates[k][1]},t2:{value:plates[k][2]},uO:{value:new THREE.Vector4(-x,cy-1.62,back,R)},uD:{value:new THREE.Vector3(...D)},uF:{value:new THREE.Vector3(...F)},uH:{value:deep}}),
    vertexShader:`varying vec3 vP,vC; void main(){ vP=position; vC=transpose(mat3(modelMatrix))*(cameraPosition-modelMatrix[3].xyz); gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
    fragmentShader:GLSL+DEC+`varying vec3 vP,vC; uniform sampler2D t0,t1,t2; uniform vec4 uO; uniform vec3 uD,uF; uniform float uH;
      vec4 at(sampler2D t,vec2 v,float top){ return texture2D(t,vec2(v.x*${(.5/PL.x).toFixed(4)}+.5,clamp((v.y-(${PL.v0}))/(top-(${PL.v0})),.004,.996))); }
      /* one layer: where the line of sight meets it, measured from the middle of its horizon */
      vec2 hit(vec3 d,float D,float f){ vec3 p=vC+d*((vC.z-uO.z+D)/-d.z); return (p.xy-vec2(uO.x,0.))/f; }
      vec3 view(vec3 d,vec2 w,float under,out float land){ vec2 a=hit(d,uD.x,uF.x),b=hit(d,uD.y,uF.y),e=hit(d,uD.z,uF.z); vec2 k=vec2(1.,mix(1.,-1.,under)); a=a*k+w; b=b*k+w*1.0; e=e*k+w*.8; e.y-=.030+under*.028; a.y=a.y<.7?a.y:.7+.75*(1.-exp(-(a.y-.7)/.75));
        vec3 c=lin(at(t0,vec2(a.x,max(a.y,.01)),${PL.v1[0].toFixed(2)}).rgb); vec4 m=at(t1,b,${PL.v1[1].toFixed(2)}); m.a*=step(abs(b.x),${(PL.x*.99).toFixed(3)})*step(b.y,${(PL.v1[1]*.98).toFixed(3)}); c=mix(c,lin(m.rgb/max(m.a,.01)),m.a); vec4 h=at(t2,e,${PL.v1[2].toFixed(2)}); float bank=-.106+.020*(vnoise(vec2(e.x*26.,3.))-.5)+.007*(vnoise(vec2(e.x*110.,9.))-.5); land=smoothstep(.55,.85,h.a)*smoothstep(bank-.0025,bank,e.y)*step(e.y,${(PL.v1[2]*.97).toFixed(3)}); if(e.y>-.03)h.rgb/=max(h.a,.05); h.rgb*=mix(.72,1.,smoothstep(bank,bank+.012,e.y)); return mix(c,lin(h.rgb),land); }
      void main(){ vec3 d=vP-vC; vec2 o=vC.xy+d.xy*((vC.z-uO.z)/-d.z); if(vC.z<uO.z||length(o-uO.xy)>uO.w)discard;   // only through its own window, never from the garden
      d=normalize(d); float land; vec3 c=view(d,vec2(0.),0.,land); float y=-d.y/-d.z;
      if(land<.99&&y>-.001){ float t=uH/max(-d.y,.004); vec2 p=vec2(vC.x+d.x*t,vC.z+d.z*t); float g=1.+t*.035; float s=vnoise(p*vec2(.16,.62)/g+vec2(uTime*.03,uTime*.10))-.5, s2=vnoise(p*vec2(.42,2.1)/g+7.+vec2(-uTime*.05,uTime*.16))-.5, n=min(1.,y*22.+.12), l2; vec2 w=vec2(s2*.030+s*.02,s*.050+s2*.030)*n; vec3 q=view(d,w,1.,l2);
        float fr=mix(.42,.86,exp(-max(y,0.)*7.)); vec3 b=mix(vec3(.12,.50,.70),vec3(.03,.27,.50),smoothstep(.02,.42,y+s*.05)); q=mix(b,q,fr)*(1.+.10*step(.17,s+s2*.5)-.06*step(.17,-s-s2*.5)); q=mix(q,vec3(.92,.98,.97),smoothstep(.40,.46,s*.75+s2*.62)*.62*smoothstep(.012,.05,y)*(1.-smoothstep(.30,.7,y))); q=mix(vec3(.80,.92,.95),q,smoothstep(0.,.022,y)*.6+.4); c=mix(q,c,land); }
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`})); m.position.set(x,1.62,-back); m.frustumCulled=false; return m };
  B.add(picture(0,{S:L+4,f:[19,12.6,10.5],back:90,x:0,cy:3.95,R:3.4,D:[80,44,27],deep:3.4,wide:420})); B.position.z=-L;
  /* and what really stands out there: a gate in the water, its double below it */
  { const y=1.62-3.4; for(const[o,x,z,s,ry]of[[torii(lo),-4.6,-25,1.25,.22]]){ put(B,o,x,y,z,s,ry); const d=o.clone(); d.scale.y=-s; d.position.y=y; B.add(d) }
    const w=new THREE.Mesh(new THREE.PlaneGeometry(16,18).rotateX(-PI/2),new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:uniforms({}),vertexShader:`varying vec2 vU,vW; void main(){ vU=uv; vW=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,fragmentShader:GLSL+`varying vec2 vU,vW; void main(){ float s=vnoise(vW*vec2(.5,2.6)+vec2(0.,uTime*.2))-.5; vec2 e=abs(vU*2.-1.); gl_FragColor=vec4(vec3(.36,.68,.82),(.52+.6*step(.16,s))*(1.-smoothstep(.5,1.,max(e.x,e.y)))); 
      #include <colorspace_fragment>
    }`})); w.position.set(-4.6,y+.02,-22); w.renderOrder=22; B.add(w) }
  const frame=B; put(frame,trees.sakura(q),-8.4,-1.6,-8.2,.60,.5); for(const[x,y,z,k,s]of[[-4.6,-.5,-3.2,'azalea',1.2],[-3.0,-.75,-2.6,'green',1.0],[4.5,-.45,-3.2,'green',1.35],[3.1,-.8,-2.6,'azalea',1.0],[6.6,-.3,-5,'azalea',1.7]])put(frame,trees.bush((x*3+20)|0,k,lo),x,y,z,s,x); await nap();
  G.add(B); for(const w of hall.wings){ const o=new THREE.Group(), m=picture(w.side>0?1:3,{S:w.L,f:[13,8.6,7.2],back:60,x:(w.i>>1)-1,cy:1.95,R:1.3,D:[70,38,23],deep:3.4,wide:300}), low=w.low=new THREE.Group(); o.position.z=-w.L; o.add(m,low); for(const[x,k,s]of[[-1.75,'azalea',.62],[1.7,'green',.66]])put(low,trees.bush((x*3+20)|0,k,lo),x,.15,-1.5,s,x); w.o.add(o) }
  /* the garden: open lawn, a tree or two at the edges of the view, low flowers. Everything here has the lake behind it */
  const yard=new THREE.Group(), lawnM=outsideMat(), spots=[]; const near=(o,x,z,tall,wide)=>{ const b=new THREE.Box3().setFromObject(o), k=Math.min(tall/(b.max.y-Math.max(0,b.min.y)),wide/Math.max(b.max.x-b.min.x,b.max.z-b.min.z)); put(yard,o,x,LAWN,z,k,r()*6); spots.push([x,z,wide*.36]) };
  for(const s of[-1,1]){ const m=new THREE.Mesh(new THREE.PlaneGeometry(17,L+36).rotateX(-PI/2),lawnM); m.position.set(s*(WX+.35+8.5),LAWN,-(L+36)/2+3); yard.add(m);
    for(let j=0;j<=Math.ceil(L/MOD);j++){ const z=j?DOOR+MOD/2-j*MOD:-.6, k=(j+(s>0?1:0))%3, x=s*WX, tree=n=>n%2?trees.roundTree(n,lo):trees.sakura(lo), bush=(n,c)=>trees.bush(1+n%5,c,lo);
      if(j){ near(tree(j+k),x+s*8.2,z-3.0,4.6,3.6); near(tree(j+k+1),x+s*11.5,z+2.6,4.4,3.8); near(bush(j,'azalea'),x+s*5.2,z-3.3,1.15,1.9); near(bush(j+2,'green'),x+s*6.0,z-1.3,.95,1.7); near(bush(j+1,'azalea'),x+s*7.4,z+1.5,1.05,1.9); near(bush(j+3,'green'),x+s*4.6,z+3.3,.9,1.6) }
      else [3.4,7.4,11.8].forEach((d,i)=>near(i%2?bush(i,'azalea'):tree(i+k),x+s*d,z-.2,i%2?1.3:3.9,2.4)); await nap() } } G.add(yard);
  { const g=new THREE.CircleGeometry(1,20).rotateX(-PI/2), m=new THREE.InstancedMesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`,fragmentShader:`varying vec2 p; void main(){ gl_FragColor=vec4(.02,.16,.13,.42*(1.-smoothstep(.35,1.,length(p)))); }`}),spots.length), M=new THREE.Matrix4(); spots.forEach(([x,z,w],i)=>m.setMatrixAt(i,M.makeScale(w*1.15,1,w).setPosition(x+w*.3,LAWN+.012,z-w*.15))); m.frustumCulled=false; m.renderOrder=21; yard.add(m) }
  const stand=w=>{ B.visible=!w };
  return {o:G,sky,far:new THREE.Group(),yard,view:B,stand} }
