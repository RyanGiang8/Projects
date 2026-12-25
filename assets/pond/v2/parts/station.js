/* The country station where the little yellow train stops: a shingled house overgrown with ivy, a plank platform, one track that comes round the lake and leaves between cherry trees.
   It has a space of its own, laid out like the pond's (sun behind you, you look toward -z). Metres; the rails lie at y = 0 along x, the train travels toward -x and stops with its middle door at x = 0. */
import { THREE, U, PAL, GLSL, uniforms, painted, rng, clamp, lerp, smooth, fbm, canvasTex, groundY } from '../kit.js';
import { Geo, MI, mat4, rect, face, boards, shoji, lantern, shingles, backing, frame, pot, firewood } from './village.js';
import * as F from './trees.js'; import { overhead, verge, bank } from './trackside.js';
export const FLOOR=1.08, EDGE=1.56, VIEW={x:-5.4,y:1.08+1.5,z:3.75,yaw:-1.0,pitch:-.01}, PEAK=-.80, BACK=42;   // the platform's height and edge; where you stand while the train rolls in, eyes as high as they are aboard. BACK: how far behind the pond's viewer the platform stands
const TAU=Math.PI*2, SERIF="'Shippori Mincho',serif", INK='#1d4b57', LAKE=-1.5;

/* ---------- the line: straight past the platform, then a long bend out over the lake ---------- */
const S0=27, RAD=58, BEND=1.18;
export function track(s){ if(s<=S0)return{x:s,z:0,a:0}; const t=Math.min(BEND,(s-S0)/RAD), e=s-S0-t*RAD, c=Math.cos(t),n=Math.sin(t); return{x:S0+RAD*n+c*e,z:-RAD*(1-c)-n*e,a:t} }   // s: metres back from the stop. a: how far it has turned
/* put the whole train on the line, its front car's middle door s metres short of the stop */
export function onTrack(train,s,L){ train.cars.forEach((c,i)=>{ const m=s+i*L, A=track(m-4.1),B=track(m+4.1); c.position.set((A.x+B.x)/2,0,(A.z+B.z)/2); c.rotation.y=Math.atan2(-(B.z-A.z),B.x-A.x) }) }

/* from here to the pond's own space and back. Turning right round from the pond, half a turn to the left, brings you face to face with the doors; VIEW is on the way there */
const TH=-Math.PI, cT=Math.cos(TH), sT=Math.sin(TH);
export const toHere=p=>({x:VIEW.x+p.x*cT+(p.z-BACK)*sT,y:p.y,z:VIEW.z-p.x*sT+(p.z-BACK)*cT,yaw:p.yaw+TH,pitch:p.pitch}), toPond=p=>{const a=p.x-VIEW.x,b=p.z-VIEW.z;return{x:a*cT-b*sT,y:p.y,z:BACK+a*sT+b*cT,yaw:p.yaw-TH,pitch:p.pitch}};
const pondZ=(x,z)=>BACK+(x-VIEW.x)*sT+(z-VIEW.z)*cT, pondX=(x,z)=>(x-VIEW.x)*cT-(z-VIEW.z)*sT;

/* ---------- the ground and the lake ---------- */
const hill=()=>0;
export function land(x,z){ const shoreZ=-6.2-1.6*Math.sin(x*.11)-(fbm(x*.08+3,z*.08)-.5)*3-Math.max(0,-x-6)*.9, lake=smooth(1.5,-5,z-shoreZ)*smooth(-32,-18,x+z*.15+4), n=(fbm(x*.09+4,z*.09+2)-.4); let y=-.16+n*.9*smooth(4,12,Math.abs(z-2)); y+=hill(x,z)+Math.max(0,z-13)*.05*smooth(6,20,x)*3+smooth(24,48,x)*smooth(-3,8,z)*5; const t=smooth(3.4,1.9,Math.abs(z))*smooth(34,26,x); y=lerp(y,-.16,t); y=lerp(y,-3.4,lake); const pz=pondZ(x,z),px=pondX(x,z); return hill(x,z)>.4||Math.abs(px)>50?y:lerp(y,groundY(px,24),smooth(33,24.5,pz))-.4*smooth(25.6,24.2,pz) }   // it meets the pond's meadow without a step
function ground(q){ const nx=q>.7?130:80,nz=q>.7?86:54,g=new THREE.PlaneGeometry(1,1,nx,nz),p=g.attributes.position; for(let i=0;i<p.count;i++){ const u=p.getX(i)*2,v=p.getY(i)*2,x=8+Math.sign(u)*(Math.abs(u)*32+u*u*62),z=-(Math.sign(v)*(Math.abs(v)*22+v*v*40))+0; p.setXYZ(i,x,land(x,z),z) } g.computeVertexNormals(); { const I=[],ix=g.index.array,out=i=>{const x=p.getX(i),z=p.getZ(i);return pondZ(x,z)<23.2&&Math.abs(pondX(x,z))<47&&hill(x,z)<.4}; for(let i=0;i<ix.length;i+=3)if(!(out(ix[i])&&out(ix[i+1])&&out(ix[i+2])))I.push(ix[i],ix[i+1],ix[i+2]); g.setIndex(I) } const m=new THREE.Mesh(g,painted({hi:'#cbe88c',lit:'#b4dc7e',mid:'#84c878',shade:'#54aa7e',brush:.8,side:THREE.DoubleSide})); m.name='station-ground'; m.renderOrder=5; return m }
const C=c=>({value:new THREE.Color(c)});
function lake(){ const m=new THREE.Mesh(new THREE.PlaneGeometry(420,170).rotateX(-Math.PI/2),new THREE.ShaderMaterial({uniforms:uniforms({c0:C('#bfeadf'),c1:C('#66c1d8'),c2:C('#3b93c6'),cS:C('#e9f8fb')}),vertexShader:`varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:GLSL+`uniform vec3 c0,c1,c2,cS; varying vec3 vW; void main(){ vec3 V=cameraPosition-vW; float d=length(V); V/=d; vec2 P=vW.xz; float t=uTime, far=smoothstep(12.,120.,d); vec3 c=mix(c1,c2,smoothstep(.35,.7,vnoise(P*vec2(.03,.09)+t*.01))); c=mix(c,cS,pow(1.-clamp(V.y,0.,1.),5.)*.62);
    float r=vnoise(P*vec2(.22,1.5)+vec2(t*.25,t*.12))*.6+vnoise(P*vec2(.6,3.6)-vec2(t*.3,t*.2))*.4; c+=vec3(.20,.22,.18)*smoothstep(.62,.70,r)*(1.-far*.7); c*=1.-.10*smoothstep(.42,.34,r)*(1.-far);
    float g=smoothstep(.80,.86,vnoise(P*vec2(1.1,5.)+vec2(t*.8,-t*.5)))*smoothstep(.5,.8,vnoise(P*.09-t*.05)); c+=vec3(.5,.5,.42)*g*(1.-far); gl_FragColor=vec4(aerial(toned(c),d*.8),1.);
    #include <colorspace_fragment>
  }`})); m.position.set(70,LAKE,-86); m.name='lake'; m.renderOrder=4; return m }

/* wooded islands out on the lake: the very strip that goes by the train's windows afterwards (../../ride/mid-*.webp), standing on the water with its double below it.
   So what you see through the car as you step in is what the ride goes on with. u: metres along that strip, as it is measured there */
const ISLE={D:40,K:40/2.6,u0:-2.0,u1:9.6,at:5.55,x:-4,top:.795,H:1.10,W:15,e:FLOOR+1.5-LAKE};
function isles(){ const {D,K,u0,u1,at,x,top,H,W,e}=ISLE, P=[],T=[],I=[], z0=1.2, X=u=>(u-at)*K+x, row=(y,z,v)=>{for(const u of[u0,u1]){P.push(X(u),y,z);T.push(u/W,1-v/H)}}; row(LAKE+top*K,-D+z0,0);row(LAKE,-D+z0,top); const n=9,low=(H-top)*K; for(let i=1;i<=n;i++){const h=low*Math.pow(i/n,1.4);row(LAKE+.03,z0-D*e/(e+h),top+h/K)} for(let i=0;i<=n;i++){const a=i*2;I.push(a,a+1,a+2,a+1,a+3,a+2)}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(T,2));g.setIndex(I); const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,uniforms:uniforms({map:{value:null}}),vertexShader:`varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:GLSL+`uniform sampler2D map; varying vec2 vU; varying vec3 vW; void main(){ vec2 u=vU; float k=smoothstep(${(1-top/H).toFixed(4)},${(1-top/H-.02).toFixed(4)},u.y); u.x+=k*(vnoise(vec2(vW.x*.10,vW.z*.9+uTime*.5))-.5)*.0016; vec4 t=texture2D(map,u); if(t.a<.01)discard; float d=distance(vW,cameraPosition); gl_FragColor=vec4(mix(t.rgb,toned(uHaze),smoothstep(60.,300.,d)*.55),t.a);
    #include <colorspace_fragment>
  }`})); m.name='isles'; m.visible=false; m.frustumCulled=false; let was='';
  /* name: the picture that goes with the hour */
  m.userData.hour=async name=>{ if(name===was)return; was=name; try{ const im=new Image(); im.src='/assets/pond/ride/'+name+'.webp'; await im.decode(); if(name!==was)return; const t=new THREE.Texture(im); t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;t.wrapS=THREE.RepeatWrapping;t.needsUpdate=true; m.material.uniforms.map.value?.dispose(); m.material.uniforms.map.value=t; m.visible=true }catch(e){ was='' } }; return m }

/* the far shore: woods seen from a long way off, one soft crown beside the next, right down to the water */
function shoreline(q){ const n=q>.7?900:420, P=[],N=[],I=[], rows=5, R0=66, a0=-2.25, a1=1.75, r=rng(12), T=[]; for(let i=0;i<190;i++)T.push([lerp(a0,a1,(i+r()*.8)/190),r.range(.014,.034),r.range(5.5,9.5)*(.6+.8*fbm(i*.12,4)),r()<.16?1:0]);
  const top=a=>{ let y=3.4; for(const[c,w,h,fir]of T){ const u=Math.abs(a-c)/(fir?w*.55:w); if(u<1)y=Math.max(y,h*(fir?1.35*Math.pow(1-u,.8):Math.pow(1-u*u,.42))) } return y };
  for(let i=0;i<=n;i++){ const a=lerp(a0,a1,i/n), h=top(a)*(.70+.55*smooth(.55,1.15,a)), R=R0+5*Math.sin(a*2.3)+70*smooth(.55,1.15,a); for(let k=0;k<=rows;k++){ const v=k/rows, rr=R+v*5; P.push(Math.sin(a)*rr,LAKE+h*v,-Math.cos(a)*rr); const s=Math.sin(i*.9)*.5; N.push(-Math.sin(a)*(1-v)*.6+s*.5,.25+v*.75,Math.cos(a)*(1-v)*.6+.2) } if(i)for(let k=0;k<rows;k++){const c=i*(rows+1)+k,d=c-rows-1;I.push(d,c,d+1,c,c+1,d+1)} }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setIndex(I); const m=new THREE.Mesh(g,painted({hi:'#a6d68a',lit:'#83c586',mid:'#62b083',shade:'#3f8f7c',brush:.55,soft:.05,side:THREE.DoubleSide,receive:false})); m.name='far-shore'; m.renderOrder=3; return m }

/* ---------- words on boards ---------- */
const canvas=(w,h,K=200)=>{const c=document.createElement('canvas');c.width=w*K;c.height=h*K;const g=c.getContext('2d');g.scale(K,K);g.textAlign='center';g.textBaseline='middle';return[c,g]};
function sheet(c,w,h){ return new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.ShaderMaterial({uniforms:uniforms({map:{value:canvasTex(c,{anisotropy:8})}}),vertexShader:`varying vec2 vU; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,fragmentShader:GLSL+`uniform sampler2D map; varying vec2 vU; varying vec3 vW; void main(){ vec3 c=texture2D(map,vU).rgb; c*=.94+.12*fbm2(vU*vec2(9.,5.)); gl_FragColor=vec4(toned(c)+c*vec3(.75,.42,.16)*smoothstep(.42,.62,uNight),1.);
    #include <colorspace_fragment>
  }`})) }
const fit=(g,t,w,z,wt=600)=>{ g.font=`${wt} ${z}px ${SERIF}`; const m=g.measureText(t).width; if(m>w)g.font=`${wt} ${z*w/m}px ${SERIF}` };
function nameBoard(w,h,here){ const[c,g]=canvas(w,h); g.fillStyle='#fff6df';g.fillRect(0,0,w,h); g.fillStyle=INK; fit(g,here,w*.86,h*.42); g.fillText(here,w/2,h*.41); g.fillStyle='#efb33a';g.fillRect(0,h*.76,w,h*.09); g.fillStyle='#e8745a';g.fillRect(w/2-h*.06,h*.745,h*.12,h*.12); return sheet(c,w,h) }
function hangBoard(w,h,t){ const[c,g]=canvas(w,h); g.fillStyle='#2c4650';g.fillRect(0,0,w,h); g.strokeStyle='rgba(255,236,196,.55)';g.lineWidth=.014;g.strokeRect(.045,.045,w-.09,h-.09); g.fillStyle='#ffeec8'; fit(g,t,w*.80,h*.50); g.fillText(t,w/2,h*.53); return sheet(c,w,h) }

/* ---------- the station itself: one mesh ---------- */
const HX=[4.6,11.4], HZ=[4.55,7.7];   // the house
function building(q){ const hi=q>.7, g=new Geo(1204), r=g.r, Y=FLOOR, X0=-8.6, X1=17.5, Z1=8.1;
  // platform: a stone wall, a kerb, planks behind it
  for(let x=X0;x<X1-.05;){ const w=Math.min(r.range(.55,1.0),X1-x); for(const[y,h]of[[.22,.48],[.66,.42]])g.box(x+w/2+(y>.5?.12:0),y,EDGE+.20,w-.025,h-.02,.34,{mat:'stone',bev:.04,jit:1.8}); x+=w }
  for(let x=X0;x<X1-.05;x+=1.05)g.box(Math.min(X1,x+.525),Y-.06,EDGE+.24,1.03,.14,.52,{mat:'stone',bev:.025,tone:.6}); for(const e of[X0,X1])g.box(e,.5,(EDGE+Z1)/2+.1,.3,1.02,Z1-EDGE-.1,{mat:'stone',bev:.05});
  g.box((X0+X1)/2,.42,4.9,X1-X0-.2,.9,6.2,{mat:'stone',bev:0,tone:-.4});
  for(let x=X0;x<X1;x+=.42)g.box(Math.min(X1-.2,x+.2),Y+.006,EDGE+.68,.395,.03,.30,{mat:'yellow',bev:.008,tone:-.1});   // the yellow line you stand behind
  for(let z=EDGE+.90,i=0;z<Z1;z+=.235,i++){ let x=X0; while(x<X1-.1){ const w=Math.min(r.range(2.2,4.6),X1-x); g.beam([x+.01,Y-.02+r.range(-.004,.006),z+.10],[x+w-.012,Y-.02+r.range(-.004,.006),z+.10],.222,.05,{mat:'deck',bev:hi?.008:0,jit:2}); x+=w } }
  for(let i=0;i<4;i++)g.box(X0-.35-i*.34,Y-.14-i*.27,4.6,.36,.24,2.2,{mat:'stone',bev:.04});   // steps down at the near end
  // the house
  g.at(mat4(0,Y,0),()=>{ const[x0,x1]=HX,[z0,z1]=HZ,c=(x0+x1)/2,w=(x1-x0)/2,H=2.75;
    const wall=(W,doorAt)=>{ frame(g,[-W,-W*.36,W*.36,W],.0,H,[[.10,.14],[.86,.09],[H-.12,.14]],.15); };
    face(g,Math.PI,c,0,z0,()=>{ wall(w); const u=w*.36; boards(g,u+.08,w-.08,.16,.84); shoji(g,u+.10,w-.10,.94,2.22,{nx:6,ny:5,z:.02}); boards(g,u+.08,w-.08,2.30,H-.15); // near the train: windows, a door, windows
      shoji(g,-u+.10,-.02,.10,2.22,{nx:3,ny:6,z:.03,kick:.5}); shoji(g,.02,u-.10,.10,2.22,{nx:3,ny:6,z:-.02,kick:.5}); boards(g,-u+.08,u-.08,2.30,H-.15); boards(g,-w+.08,-u-.08,.16,.84); shoji(g,-w+.10,-u-.10,.94,2.22,{nx:6,ny:5,z:.02}); boards(g,-w+.08,-u-.08,2.30,H-.15);
      for(const e of[-1,1])g.beam([e*(u+.02),2.26,.06],[e*(w-.02),2.26,.06],.10,.05,{tone:.4}) });
    face(g,-Math.PI/2,x0,0,(z0+z1)/2,()=>{ const W=(z1-z0)/2; wall(W); boards(g,-W+.08,W-.08,.16,.84); boards(g,-W+.08,W-.08,2.30,H+.05); shoji(g,-W*.36+.10,W*.36-.10,.94,2.22,{nx:4,ny:5,z:.02}); for(const e of[-1,1]){const a=e*W*.36+e*.09,b=e*W-e*.08;boards(g,Math.min(a,b),Math.max(a,b),.92,2.22)}
      boards(g,-W+.05,W-.05,H,H+1.1,{top:x=>H+.12+(W-Math.abs(x))*.62}) });
    face(g,Math.PI/2,x1,0,(z0+z1)/2,()=>{ const W=(z1-z0)/2; wall(W); boards(g,-W+.08,W-.08,.16,H); boards(g,-W+.05,W-.05,H,H+1.1,{top:x=>H+.12+(W-Math.abs(x))*.62}) }); face(g,0,c,0,z1,()=>{ wall(w); boards(g,-w+.08,w-.08,.16,H) });
    // roof: ridge along the track; the front slope runs on over the platform as the canopy
    const zr=(z0+z1)/2+.15, yr=H+1.28, zc=EDGE+.62, yc=2.98, xa=x0-1.7, xb=x1+2.3; const slope=(z)=>lerp(yr,yc,(zr-z)/(zr-zc));
    g.at(mat4(0,0,zr,Math.PI),()=>shingles(g,-xb,-xa,yr,yc,zr-zc,q)); g.at(mat4(0,0,zr),()=>shingles(g,xa,xb,yr,H-.02,z1+.75-zr,q));
    g.beam([xa-.05,yr+.05,zr],[xb+.05,yr+.05,zr],.34,.12,{mat:'wood',tone:-.3}); g.beam([xa-.05,yr+.13,zr],[xb+.05,yr+.13,zr],.14,.10,{mat:'wood',tone:.3});
    for(let x=xa+.1;x<=xb;x+=.62){ g.beam([x,yr-.10,zr],[x,yc-.10,zc+.04],.07,.10,{capMat:'cut',bev:0,tone:-.3}); g.beam([x,yr-.10,zr],[x,H-.13,z1+.68],.07,.10,{capMat:'cut',bev:0,tone:-.3}) }
    for(const x of[xa,xb]){ g.beam([x,yr-.03,zr],[x,yc-.05,zc],.06,.22,{mat:'wood',tone:.3}); g.beam([x,yr-.03,zr],[x,H-.06,z1+.72],.06,.22,{mat:'wood',tone:.3}) }
    for(const[z,h]of[[zc+.42,.15],[z0-.35,.12]])g.beam([xa,slope(z)-.23,z],[xb,slope(z)-.23,z],.13,h,{capMat:'cut'});
    // posts of the canopy with their braces
    for(const x of[xa+.35,x0+1.6,c+.9,x1+.2,xb-.35]){ const z=zc+.42,y=slope(z)-.3; g.post(x,z,.02,y,.16,{jit:1.3}); g.box(x,.06,z,.30,.14,.30,{mat:'stone',bev:.03}); for(const e of[-1,1])g.beam([x+e*.05,y-.62,z],[x+e*.55,y-.02,z],.07,.08,{bev:0}); g.beam([x,y-.02,z],[x,slope(z0-.02)-.45,z0],.09,.12,{tone:-.2}) }
    // small things: a chimney, lanterns, benches, a notice board, pots, a parcel or two
    g.box(x1-1.2,yr+.12,zr+.5,.36,1.1,.36,{mat:'stone',bev:.03}); g.box(x1-1.2,yr+.70,zr+.5,.46,.10,.46,{mat:'stone',bev:.02});
    for(const x of[xa+.35,x0+1.6,x1+.2]){ const y=slope(zc+.42)-.62; g.beam([x-.36,y+.34,zc+.42],[x+.38,y+.34,zc+.42],.04,.05,{mat:'dark',bev:0}); lantern(g,x+(x<x0-1?.36:-.34),y+.04,zc+.42,.85,q) }
    const bench=(x,z)=>{ for(let k=0;k<4;k++)g.beam([x-.85,.44,z-.02-k*.11],[x+.85,.44,z-.02-k*.11],.095,.035,{mat:'deck',tone:.4}); for(let k=0;k<3;k++)g.beam([x-.85,.62+k*.13,z+.09+k*.02],[x+.85,.62+k*.13,z+.09+k*.02],.03,.10,{mat:'deck',tone:.3}); for(const e of[-1,1]){ g.post(x+e*.66,z-.30,0,.43,.06,{mat:'dark'}); g.post(x+e*.66,z+.05,0,.95,.06,{mat:'dark'}); g.beam([x+e*.66,.40,z-.36],[x+e*.66,.40,z+.06],.05,.05,{mat:'dark',bev:0}) } }; bench(x0+1.15,z0-.22); bench(x1-1.1,z0-.22); bench(-4.6,6.9);
    pot(g,x0+.10,z0-.40,1.0,'pink',q); pot(g,x0-.35,z0+.2,1.25,'green',q); pot(g,c+1.25,z0-.35,.95,'green',q); pot(g,x0-.42,z0+.9,.9,'pink',q); g.box(x1+.75,.26,z0+.3,.62,.46,.48,{mat:'deck',bev:.02,tone:-.2}); g.box(x1+.70,.62,z0+.32,.44,.28,.36,{mat:'wood',bev:.02,tone:.4}); g.beam([x1+.42,.27,z0+.05],[x1+1.08,.27,z0+.05],.02,.05,{mat:'straw',bev:0});
    // the tall name board
    for(const e of[-1,1])g.post(1.6+e*1.12,7.35,0,2.05,.11,{}); g.box(1.6,1.55,7.35,2.36,.90,.06,{mat:'wood',bev:.02,tone:.2}); g.beam([.3,2.07,7.35],[2.9,2.07,7.35],.20,.06,{tone:.2});
    // fence along the back
    for(let x=X0+.2;x<HX[0]-.4;x+=1.35)g.post(x,Z1-.22,0,.98,.10,{}); for(const y of[.45,.86])g.beam([X0,y,Z1-.22],[HX[0]-.3,y,Z1-.22],.05,.10,{tone:.3});
    for(let x=xb+.3;x<X1;x+=1.2)g.post(x,Z1-.22,0,.98,.10,{}); for(const y of[.45,.86])g.beam([xb+.1,y,Z1-.22],[X1,y,Z1-.22],.05,.10,{tone:.3}); g.lights.push([c,1.5,z0-.5,.55,2.6],[x0-.5,1.5,(z0+z1)/2,.35,1.8]) });
  const o=g.finish({name:'station',cell:.17,reach:6,ao:1,map:hi?2048:1024}); o.userData.r=r; return o }

/* ---------- rails, sleepers, stones and poles ---------- */
function line(q){ const hi=q>.7, g=new Geo(77), r=g.r, END=hi?150:120, at=(s,o,y)=>{const t=track(s);return[t.x+Math.sin(t.a)*o,y,t.z+Math.cos(t.a)*o]}, path=(o,y,s0=-27,s1=END,st=2.4)=>{const P=[];for(let s=s0;s<=s1;s+=s<S0-3?6:st)P.push(at(s,o,y));return P};
  g.sweep(path(0,-.16,-27,END,4),{pts:[[-1.9,-.25],[-1.25,.05],[1.25,.05],[1.9,-.25]]},{mat:'stone',tone:-.3,cap:false}); for(let i=0;i<(hi?420:160);i++){ const s=r.range(-20,30),o=(r()<.5?-1:1)*r.range(1.0,1.75); const p=at(s,o,-.16-(Math.abs(o)-1.2)*.3); g.box(p[0],p[1]+.02,p[2],r.range(.08,.2),r.range(.05,.12),r.range(.08,.18),{mat:'stone',bev:.02,tone:(r()-.5)*2}) }
  for(let s=-26.6;s<END;s+=s<45?.62:1.3){ const a=at(s,-1.12+r.range(-.03,.03),-.095),b=at(s,1.12+r.range(-.03,.03),-.095); g.beam(a,b,.23,.13,{mat:'wood',bev:s<30&&hi?.015:0,jit:2,tone:-.5+(r()-.5)*.8}) }
  for(const e of[-1,1]){ g.sweep(path(e*.74,-.045),rect(.075,.09,0),{mat:'steel',tone:-.8,cap:false}); g.sweep(path(e*.74,.004),rect(.062,.02,0),{mat:'steel',tone:1,cap:false}) }
  // out over the water the line stands on stone piers
  for(let s=34;s<END;s+=11){ const p=at(s,0,0),t=track(s); g.at(mat4(p[0],0,p[2],-t.a),()=>{ g.box(0,-2.2,0,1.3,3.4,3.0,{mat:'stone',bev:.12}); g.box(0,-.62,0,1.7,.3,3.5,{mat:'stone',bev:.06,tone:.4}) }) } for(const e of[-1,1]){ g.sweep(path(e*1.72,-.50,31,END,3),rect(.16,.62,.02),{mat:'steel',tone:-.7,cap:false}); g.sweep(path(e*1.72,.42,31,END,3),rect(.06,.06,0),{mat:'mask',cap:false}); for(let s=31;s<END;s+=2.2){const p=at(s,e*1.72,0);g.post(p[0],p[2],-.2,.42,.05,{mat:'mask',bev:0,lean:[0,0]})} }
  // the wires over the line, on masts along the lake side
  overhead(g,at,[-9.5,8.5,24.5,40,56,74,94,116].filter(s=>s<END),{hi,foot:s=>s>30?-1.2:-.3,ends:[-27,END],birds:[[1.4,-1.75,.5],[1.75,-1.75,2.6],[2.6,-1.75,.2],[-3.2,-3.15,.4],[13.4,-3.15,2.9],[13.8,-3.15,.3],[14.6,-3.15,.5]]});
  // a signal, and a low fence on the lake side
  g.at(mat4(13.6,-.15,-2.75),()=>{ g.pole([0,0,0],[0,3.5,0],.06,{seg:8,mat:'steel',tone:-.4}); g.box(-.06,3.35,0,.22,.98,.42,{mat:'mask',bev:.06}); for(const[y,m]of[[3.65,'verm'],[3.35,'yellow'],[3.05,'yellow']])g.at(mat4(-.17,y,0,0,0,Math.PI/2),()=>{g.lathe(0,0,0,[[0,.03],[.09,.02],[.10,0]],10,{mat:m,tone:.8});g.lathe(0,0,0,[[.125,0],[.13,.10],[.115,.10]],10,{mat:'mask'})}); g.box(0,2.35,0,.05,.34,.60,{mat:'yellow',bev:.01}); g.box(0,.12,0,.4,.3,.4,{mat:'stone',bev:.04}) });
  for(let x=-7;x<24;x+=1.7)g.post(x,-3.05,-.4,.72,.10,{jit:2}); for(const y of[.25,.62])for(let x=-7;x<23;x+=3.4)g.beam([x-.1,y+r.range(-.02,.02),-3.05],[x+3.5,y+r.range(-.02,.02),-3.05],.05,.10,{tone:.2});
  return g.finish({name:'line',cell:.22,reach:4,ao:.8,ground:-.5,map:hi?2048:1024}) }

/* ---------- everything together. far: the pond scene's distant country, lent and turned to stand beyond the lake ---------- */
export async function createStation({q=1,far,nap=()=>{}}){ await Promise.all([document.fonts.load(`600 60px ${SERIF}`,'Train Station')]); const G=new THREE.Group(), r=rng(31), hi=q>.7, lo=Math.min(q,.6);
  const isle=isles(); await nap(); { const g=ground(q); await nap(); G.add(g,lake(),isle) } await nap(); G.add(building(q)); await nap(); G.add(line(q)); await nap();
  if(far){ far.position.set(12,-6.4,14); far.rotation.y=PEAK; far.children[0].visible=false; G.add(far,shoreline(q)) }   // its open hills would hang over the lake; woods run along the shore instead
  { const a=nameBoard(2.2,.76,'Train Station'); a.position.set(1.6,FLOOR+1.55,7.315); a.rotation.y=Math.PI; G.add(a); const h=new Geo(5); for(const e of[-1,1])h.beam([HX[0]-1.42,FLOOR+3.0,EDGE+1.62+e*.62],[HX[0]-1.42,FLOOR+2.66,EDGE+1.62+e*.62],.02,.02,{mat:'dark',bev:0}); h.box(HX[0]-1.42,FLOOR+2.45,EDGE+1.62,.05,.46,1.62,{mat:'wood',bev:.015}); G.add(h.finish({name:'hang',map:256,cell:.1})); for(const e of[-1,1]){ const b=hangBoard(1.54,.38,'Train Station'); b.position.set(HX[0]-1.42+e*.029,FLOOR+2.45,EDGE+1.62); b.rotation.y=e*Math.PI/2; G.add(b) } }
  const put=(o,x,z,s=1,ry=r()*TAU,y=land(x,z)-.12)=>{ o.position.set(x,y,z); o.scale.setScalar(s); o.rotation.y=ry; G.add(o); return o };
  // ivy: small bushes growing along the edge of the canopy, over the roof and up the posts
  const grow=(x,y,z,k,sx=1,sy=1,kind='green')=>{ const o=F.bush(1+(r()*4|0),kind,lo); o.position.set(x,y,z); o.rotation.y=r()*TAU; o.scale.set(k*sx,k*sy,k*sx); G.add(o) }; const yc=FLOOR+2.98, zc=EDGE+.62, up=z=>yc+(z-zc)*.262;
  for(let x=HX[0]-1.6,i=0;x<HX[1]+2.3;x+=.62,i++){ const n=Math.sin(i*1.9)*.5+.5; if(n<.12)continue; grow(x,yc-.20-.12*n,zc+.14,.30+.16*n,1.15,.85,i%7===3?'azalea':'green'); if(n>.45)grow(x+.3,up(zc+.8)-.12,zc+.85,.34+.1*n,1.3,.6) }
  for(const[x,z,k]of[[4.2,1.9,.5],[5.4,3.0,.42],[8.4,1.6,.46],[9.6,2.6,.5],[12.6,2.0,.52],[3.3,3.4,.44]])grow(x,up(zc+z)-.16,zc+z,k,1.4,.5); for(let i=0;i<4;i++)grow(HX[0]-1.35,FLOOR+.95+i*.55,EDGE+1.10,.17,1,1.5); for(let i=0;i<3;i++)grow(HX[0]-.12,FLOOR+.2+i*.7,HZ[1]-.5-i*.2,.34,1,1.3,i===1?'azalea':'green'); await nap();
  // where the line leaves: a few trees beside it, one of them a cherry
  for(const[x,z,k,ry]of[[-16.6,5.2,.92,3.4],[-24.4,4.9,.95,5],[-15.0,9.4,.95,.9],[-22.8,9.6,1,2.8],[-22.5,-5.0,.95,4.4]])put(ry===3.4?F.sakura(q):F.roundTree((Math.abs(x*3)|0)%4,lo),x,z,k,ry); for(const[x,z,k,s]of[[-11.2,3.6,'azalea',.9],[-13.6,3.3,'green',.9],[-15.4,3.6,'azalea',1],[-18.4,3.3,'green',1],[-20.4,3.7,'azalea',.9],[-22.6,3.3,'green',1.1],[-26.4,3.2,'azalea',1.1],[-27.8,-1.8,'green',1.4],[-28.2,2.4,'green',1.3]])put(F.bush(1+(Math.abs(x*7)|0)%4,k,lo),x,z,s); await nap();
  // planting
  for(const[x,z,k,s]of[[-9.8,2.6,'green',.8],[-10.6,5.6,'azalea',.9],[-7.4,9.3,'azalea',.9],[-4.8,9.6,'green',.95],[-2.2,9.2,'azalea',.8],[.6,9.5,'green',1],[2.9,9.3,'azalea',.85],[13.3,9.2,'green',1.1],[15.6,9.4,'azalea',1],[18.6,6.6,'green',1.1],[19,3.4,'azalea',.9],[21.5,2.9,'green',.9],[24.5,3.2,'azalea',1],[-13.4,3.9,'green',1.2],[-11.6,-4.6,'azalea',1.1]])put(F.bush(1+(Math.abs(x*7)|0)%4,k,x>-6&&x<4&&z>0?q:lo),x,z,s); await nap();
  // the lake side: a flower bank along the fence, a tree at either hand, a gate standing in the water
  G.add(await bank({q,land,nap,hedge:[-12.5,26],open:4.4,z:-3.75,trees:[['sak',-7.2,-6.0,.78,1.1],['round',-10.6,-6.4,.8,2],['round',27.5,-6.2,.8,.4]],things:[['lantern',-3.3,-4.35,1.05,.3],['torii',4.6,-17,2.1,-.18,LAKE-.35]]}));
  G.add(verge({n:q>.7?4200:2000,x0:-15,x1:12,band:[9.2,25.5],y:land,seed:31,tall:.95})); await nap();
  G.add(verge({n:q>.7?1500:620,x0:-13,x1:26,band:[-1.95,-4.6],y:land,seed:5})); await nap(); G.add(verge({n:q>.7?420:180,x0:-13,x1:26,band:[1.35,1.62],y:()=>-.2,seed:9,tall:.8})); await nap();
  put(F.roundTree(2,lo),17.2,10.2,.95,.4); for(const[x,z,k,s]of[[5.5,13.1,'green',.55],[4.0,12.3,'azalea',.5],[12.9,13.2,'azalea',.55],[11.5,12.2,'green',.5],[1.2,15.6,'azalea',.75],[-3.4,17.4,'green',.7],[7.8,16.4,'azalea',.7],[-7.6,14.2,'azalea',.7]])put(F.bush(1+(Math.abs(x*7)|0)%4,k,lo),x,z,s); put(F.roundTree(1,lo),12.2,12.6,1.0); put(F.roundTree(2,lo),21.6,8.6,.95); put(F.roundTree(3,lo),4.8,12.6,1.05); put(F.roundTree(4,lo),27.5,6.6,1.05); put(F.roundTree(1,lo),33,9.4,1.2); put(F.roundTree(3,lo),-20,-9.6,1.0); await nap();
  for(let i=-8;i<=8;i+=2){ const h=toHere({x:i*2.3+Math.sin(i*2.7)*.6,z:24.6+Math.sin(i*1.7)*.7,y:0,yaw:0}); put(F.bush(1+(i+8)%4,i%8?'green':'azalea',lo),h.x,h.z,.8+.25*Math.sin(i*3.1)**2) } await nap();
  for(let i=0;i<22;i++){ const s=i%2?1:-1, a=17+(i>>1)*4.1+r()*1.5, h=toHere({x:s*a,z:26.2+r()*3+(i%4>1?3:0),y:0,yaw:0}); if(Math.abs(h.z)>6)put(i%5===3?F.cedar(1+i%3,lo):F.roundTree(1+i%4,lo),h.x,h.z,r.range(1,1.4)) } await nap();   // a wood along the seam between the two countries
  [[16,16],[20.5,14],[25,12.5],[30,14.6],[36,11],[39,15.5],[8.5,17],[-27,7.4],[-31,5],[-25.5,-6.2],[-22.4,-9.5],[43,6.4],[34,3.8],[-31,-3]].forEach(([x,z],i)=>put(F.cedar(1+i%3,lo),x,z,r.range(.85,1.25)));
  G.updateMatrixWorld(true); 
  /* the lamps, for the night */
  const amber=[1.75,.78,.24], L=[[HX[0]-1.0,FLOOR+2.2,EDGE+1.04,3.0,1.1],[HX[0]+1.26,FLOOR+2.2,EDGE+1.04,3.0,1.0],[HX[1]-.14,FLOOR+2.2,EDGE+1.04,3.0,1.0],[(HX[0]+HX[1])/2,FLOOR+1.5,HZ[0]-.5,3.4,1.1],[HX[0]-.5,FLOOR+1.5,6.1,2.6,.8],[VIEW.x+16.2,2.0,VIEW.z+BACK-15.9,4.6,1.5],[VIEW.x+24.6,4.6,VIEW.z+BACK-12.2,5.0,1.5]], pos=U.lamp.value.map((_,i)=>L[i]?new THREE.Vector4(L[i][0],L[i][1],L[i][2],1/(L[i][3]**2)):new THREE.Vector4(0,-99,0,1)), colour=U.lamp.value.map(()=>new THREE.Vector3());
  let k0,k1,k2,k3,k4; const shade={map:null,box:new THREE.Vector4()}, on=()=>{ k0=U.lamp.value;k1=U.lampC.value;k2=U.shadeOn.value;k3=U.shade.value;k4=U.shadeBox.value; const v=smooth(.36,.52,U.night.value); colour.forEach((c,i)=>L[i]&&c.set(...amber).multiplyScalar(L[i][4]*v)); U.lamp.value=pos;U.lampC.value=colour; if(shade.map&&U.night.value<.42){U.shade.value=shade.map;U.shadeBox.value=shade.box;U.shadeOn.value=1}else U.shadeOn.value=0 }, off=()=>{ U.lamp.value=k0;U.lampC.value=k1;U.shadeOn.value=k2;U.shade.value=k3;U.shadeBox.value=k4 };
  return {o:G,on,off,shade,hour:isle.userData.hour} }
