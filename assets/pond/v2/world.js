/* The pond scene, v2: a real 3D world behind the page (three.js, no build step).
   Parts are modelled in ./parts; shared colours, terrain and light live in ./kit.js. */
import { THREE, U, SUN, PAL, GLSL, uniforms, patches, rng, clamp, lerp, smooth, shore, groundY, streamX } from './kit.js';
import * as distance from './parts/distance.js'; import { ask, due, settled, thanks } from './parts/ahead.js'; import * as trees_ from './parts/trees.js'; import * as ground from './parts/ground.js'; import * as village from './parts/village.js';
import { night as nightfall, moonlight } from './parts/night.js';
import { leafShade, crowns, sunRays, rayHour } from './parts/sunlight.js'; import { createShip } from './parts/ship.js'; import { trainSoon, CAR, IN, WALK, stepIn } from './parts/train.js'; import { createStation, toHere, toPond as fromYard, onTrack, VIEW, FLOOR, BACK } from './parts/station.js'; import { createHillside } from './parts/hillside.js'; import { createSchool } from './parts/pond-koi.js'; import { createCreatures } from './parts/creatures.js'; import { probe } from './parts/power.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, root = document.documentElement, TAU = Math.PI*2;
const rnd = (a,b) => a+(b-a)*Math.random(), cv = document.getElementById('scene'), nap = () => new Promise(r=>setTimeout(r));
const Q = new URLSearchParams(location.search);

/* ---------- clouds the words sit on ---------- */
const hosts=[...document.querySelectorAll('.on-cloud')]; let distanceMod=null;
hosts.forEach(h=>{const s=document.createElement('span');s.className='puff';s.setAttribute('aria-hidden','true');h.prepend(s)});
const panelOf=(h,i)=>{ const small=innerWidth<700; return [h.offsetWidth,h.offsetHeight,small?40:92,i+3,Math.min(devicePixelRatio||1,small?1.5:1.25)] }, askClouds=()=>hosts.forEach((h,i)=>{ const a=panelOf(h,i); ask(asked[i]=distanceMod.panelName(...a),'panelData',...a) }), asked=[];
function paintClouds(only){ if(!distanceMod) return; const small=innerWidth<700, pad=small?40:92, d=Math.min(devicePixelRatio||1,small?1.5:1.25);
  hosts.forEach((h,i)=>{ if(only&&only!==h) return; const w=h.offsetWidth,hh=h.offsetHeight,key=w+'x'+hh,s=h.firstElementChild; if(s.dataset.k===key) return;
    s.dataset.k=key; const c=distanceMod.cloudPanel(w,hh,pad,i+3,d); c.style.cssText='display:block;width:100%;height:100%'; s.replaceChildren(c); s.style.cssText=`left:${-pad}px;top:${-pad}px;width:${w+pad*2}px;height:${hh+pad*2}px` }) }

window.__began=1; const still=()=>window.__lite?.(), PW=window.__lite?.on?{soft:true,k:99}:probe(), LIGHT=PW.k>1.9; let R; if(PW.soft||PW.k>14)still(); else try { R=new THREE.WebGLRenderer({canvas:cv,antialias:true,stencil:false,powerPreference:'high-performance'}) } catch(e) { still() }

const T = new THREE.TextureLoader(), tex = u => new Promise((res,rej)=>T.load(u,t=>{t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;res(t)},0,rej));
const scene=new THREE.Scene(), koiScene=new THREE.Scene(), over=new THREE.Scene();
const cam=new THREE.PerspectiveCamera(50,1,.25,2400), ocam=new THREE.OrthographicCamera(0,1,0,1,-10,10);
const NOREFLECT=1; cam.layers.enable(NOREFLECT);
let W=1,H=1,small=innerWidth<700,quality=1; const q=small?.5:1; const fine=small||LIGHT?.5:1;   // fine: how many leaves, blades and tiles everything is made of. A slower computer gets the phone's
/* where you stand when the page opens. A phone's tall, narrow window stands further back and a little to the right, so the house and trees fit beside the bridge */
const WIDE={x:0,y:3.3,z:16,yaw:0,pitch:-.035}, PHONE={x:1.0,y:4.7,z:17.4,yaw:-.045,pitch:-.045}, view=()=>small?PHONE:WIDE;

async function start(){ if(window.__ride){ if(window.__ride.arriving)await window.__ride.seated(); await window.__ride.fonts() }
  const M={distance,trees:trees_,ground,village}; load(12); const koiImg=tex('/assets/pond/koi.webp'); koiImg.catch(()=>{}); await document.fonts.ready; load(16);
  distanceMod=M.distance; askClouds();

  /* ---------- the world ---------- */
  const near=new THREE.Group(), trees=[], shadows=[]; scene.add(near);
  const put=(o,x,z,{s=1,ry=0,mir=false,dy=-.08,y=null,refl=true}={})=>{ o.position.set(x,y??groundY(x,z)+dy,z); o.rotation.y=ry; o.scale.set(mir?-s:s,s,s); near.add(o); o.updateMatrixWorld(true);
    for(const b of o.userData.shadow||[]){const v=new THREE.Vector3(b.x,b.y,b.z).applyMatrix4(o.matrixWorld);shadows.push([v.x,v.y,v.z,b.r*s,b.density??.8])} if(!refl)o.traverse(c=>c.layers.set(NOREFLECT)); return o };
  const G=M.ground, V=M.village, F=M.trees;
  /* houses and trees first: the ground, the far country and the clouds under the words are being worked out meanwhile (parts/ahead.js) */
  load(36); put(V.bridge(fine),0,-8,{y:0}); const hut=put(V.cottage(0,fine),small?9.3:13.5,small?-15.4:-16,{ry:-.42}), farm=put(V.cottage(1,fine),20.5,-25,{ry:-.5}); put(V.cottage(2,fine),25,-14,{ry:-.7,refl:false}); const stone=put(V.stoneLantern(fine),-6.9,-3.4,{ry:.3}); put(V.torii(fine),-15,-31,{ry:.35,s:1.15,refl:false}); const pagoda=put(V.pagoda(fine),27,-52,{s:.95,refl:false}); await due('atlas'); await nap();
  // the trees that frame the view and part as you walk in
  const frame=(o,x,z,side)=>{trees.push({o,x,z,side,k:1});return put(o,x,z,{mir:side>0,refl:false})}; const fx=small?10.2:11.2;
  load(44); frame(F.frameTree(1,fine),small?-9.1:-fx,small?8.4:7.6,-1); await nap(); frame(F.frameTree(2,fine),fx+(small?1.3:.4),small?7.6:6.6,1); await nap();
  load(52); put(F.sakura(fine),small?-8.3:-9.6,small?-9:-7.6,{ry:.2,s:1.02}); await nap();
  put(F.frameTree(3,fine),17.5,-6.5,{mir:true,s:.8,ry:.5}); put(F.frameTree(4,fine),-19,-15,{s:.82}); await nap();
  const r=rng(12), ROUND=[[-14,-24,1],[-20,-29,1.15],[-9.5,-33,.95],[9,-31,1],[14.5,-35,1.1],[22,-34,1.2],[30,-26,1.2],[-28,-20,1.25],[-33,-33,1.3],[-22,-42,1.2],[-10,-46,1],[8,-47,1.05],[18,-48,1.2],[31,-41,1.2]];
  ROUND.forEach(([x,z,s],i)=>put(F.roundTree(1+i%4,fine),x,z,{s,ry:r()*TAU}));
  [[24,-31],[27.5,-33],[31,-19],[34,-23],[36,-30],[18,-39],[33,-47],[38,-39],[-26,-34],[-30,-27],[-36,-25],[-38,-38],[-31,-47],[-17,-52],[12.5,-54],[24,-56]].forEach(([x,z],i)=>put(F.cedar(1+i%3,fine),x,z,{s:r.range(.85,1.3),ry:r()*TAU})); await nap();
  [[-10.4,1.8,'azalea'],[-11.8,-.4,'green'],[-8.2,-11.2,'green'],[-6.6,-13.4,'azalea'],[8.7,-9.6,'azalea'],[9.8,-12,'green'],[17.6,-13,'green'],[18.6,-15.2,'azalea'],[9.4,-17.6,'green'],[11.4,1.5,'green'],[12.6,3.2,'azalea'],[-13.2,4.4,'green'],[-12,7,'azalea'],[14.2,6.4,'green'],[-15.5,-7,'green'],[-20,-7,'azalea'],[22,-20,'green'],[16,-28,'green'],[-12,-20,'green'],[5.6,-15,'green'],[-6.5,-22,'green'],[7,-24,'azalea'],[-24,-14,'green'],[24,-7,'green']]
    .forEach(([x,z,k],i)=>{ const o={s:r.range(.85,1.2),ry:r()*TAU}; if(small&&z<-11&&z>-19&&x>5&&x<11)return; put(F.bush(1+i%4,k,fine),x,z,o) });   // on phones the house stands where those few grow
  /* the slopes you see from the front: azaleas, a cherry tree on either side and a few lanterns */
  { const lo=Math.min(fine,.6); [[-18.2,-9.6,'azalea',1],[-21.6,-11.4,'azalea',1.15],[-25,-11.6,'green',1.1],[-23.4,-15.6,'azalea',1.2],[-29,-15,'azalea',1.3],[-17.4,-12.4,'green',.8],[19.6,-9.2,'azalea',1],[23.4,-10.2,'azalea',1.1],[26.6,-12.6,'green',1.2],[28.4,-15.4,'azalea',1.25],[21.2,-7.4,'green',.85],[31,-12.6,'azalea',1.2]].forEach(([x,z,k,s],i)=>put(F.bush(1+i%4,k,lo),x,z,{s,ry:i*2.4,refl:false}));
    put(F.sakura(lo),-27.5,-9.6,{s:.95,ry:2.1,refl:false}); put(F.sakura(lo),33.5,-17.5,{s:1.05,ry:4,refl:false}); for(const[x,z]of[[-19.6,-13],[17.4,-10.6]])put(V.stoneLantern(lo),x,z,{s:.95,refl:false}); await nap() }
  put(F.bamboo(1,fine),20.2,-12.4,{refl:false}); put(F.bamboo(2,fine),21.8,-11,{s:.9,ry:1,refl:false}); await nap();

  await due('field');
  near.add(patches(G.terrain(fine),16,.1)); await nap(); for(const k of['grass','flowers']){const o=k==='flowers'?patches(G[k](fine)):G[k](fine);o.traverse(c=>c.layers.set(NOREFLECT));near.add(o);await nap()} near.add(patches(G.rocks(fine),14,.1)); const li=G.lilies(fine); near.add(li); {const o=G.fence(fine);o.traverse(c=>c.layers.set(NOREFLECT));near.add(o)} await nap();
  await due('peak','peak2','land','ranges','grove',...[0,1,2,3,4,5,6].map(i=>'cloud'+i)); const sky=M.distance.skyDome(q); sky.renderOrder=20; scene.add(sky); const far=M.distance.distance(q); scene.add(far); for(const i of[0,1,2])far.children[i]?.layers.set(NOREFLECT); /* hills the pond never shows: not worth drawing twice */ await nap();
  for(const[i,h]of hosts.entries()){await due(asked[i]);paintClouds(h);await nap();moonlight(h.firstElementChild.firstElementChild);await nap()}

  /* sunlight through leaves: one painted mask, read by the ground, grass and walls */
  { U.shade.value=await leafShade(shadows,[-48,-64,96,88],nap,[[-13,6,17,2.4,.8],[-9.6,6,18.4,2.2,.7],[-6.2,6,17.4,1.7,.5],[2.4,6,18.6,1.6,.45],[6.6,6,17.4,2.3,.7],[10.5,6,18,2.5,.8],[-14.5,6,12.5,2.2,.7],[8.4,6,13.4,1.7,.55],[-3.4,6,20.6,2,.7],[.4,6,22,2.4,.7],[-8.6,6,22.4,2.6,.8],[-15,6,21,2.8,.8],[-20.5,6,23,2.5,.8],[-24.5,6,20.5,2.2,.7],[-19.4,6,18.6,1.5,.5]]); U.shadeOn.value=1; G.bakeGrass(R) }

  /* the sun's rays, through the trees on the left and over the water. Not drawn once the evening comes */
  const rays=sunRays([[10.2,-12,1.8,1],[13.4,-13,1.1,.7]],{top:15}); rays.layers.set(NOREFLECT); near.add(rays); let yardRays=null;

  /* ---------- water ---------- */
  const shoreTex=(()=>{const n=512,a=new Uint8Array(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++){const s=shore(-48+96*(i+.5)/n,-64+88*(j+.5)/n),k=(j*n+i)*4;a[k]=clamp(s/8+.5)*255;a[k+3]=255}const t=new THREE.DataTexture(a,n,n);t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t})();
  const rt=()=>new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:0}), rRefl=rt(), rKoi=rt(); rRefl.texture.minFilter=THREE.LinearFilter; rRefl.depthBuffer=true;
  const ripples=Array.from({length:14},()=>new THREE.Vector4(0,0,-99,0)); const col=c=>({value:new THREE.Color(c)});
  const water=new THREE.Mesh(new THREE.PlaneGeometry(40,84,1,1).rotateX(-Math.PI/2).translate(0,0,-20), new THREE.ShaderMaterial({
    uniforms:uniforms({tR:{value:rRefl.texture},tK:{value:rKoi.texture},tS:{value:shoreTex},mR:{value:new THREE.Matrix4()},res:{value:new THREE.Vector2()},rip:{value:ripples},cShal:col('#b9eadf'),cMid:col('#62c3d2'),cDeep:col('#3a9cc4'),cPeb:col('#eef3e2'),cPeb2:col('#7fb9bd'),cLight:col('#f4fff6'),uW:col('#ffffff'),uKoiT:col('#ffffff'),uMoonP:{value:new THREE.Vector4(0,.3,-1,0)},uPath:{value:0},uPathC:col('#ffffff')}),
    vertexShader:`varying vec3 vW; varying vec4 vR; uniform mat4 mR; void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vR=mR*w;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:GLSL+`varying vec3 vW; varying vec4 vR; uniform sampler2D tR,tK,tS; uniform vec2 res; uniform vec4 rip[14]; uniform vec3 cShal,cMid,cDeep,cPeb,cPeb2,cLight,uW,uKoiT; uniform vec4 uMoonP; uniform float uPath; uniform vec3 uPathC;
    float caus(vec2 p,float t){float a=1.;for(int i=0;i<2;i++){vec2 q=p*(1.+float(i)*.45)+vec2(t*.10,-t*.07)*(i==0?1.:-1.);q+=.55*vec2(sin(q.y*1.7+t*.5),cos(q.x*1.6-t*.4));vec2 g=floor(q),f=fract(q);float d1=9.,d2=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 b=vec2(x,y);vec2 r=b+.5+.42*sin(t*.55+6.28*vec2(hash21(g+b),hash21(g+b+17.)))-f;float d=dot(r,r);if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;}a=min(a,sqrt(d2)-sqrt(d1));}return 1.-smoothstep(.0,.09,a);}
    // lamplight drawn out into long broken streaks, and the moon's path: dashes of silver that gather beneath it and ride the ripples
    vec3 nightWater(vec3 c,vec2 P,vec3 V,vec2 s,vec2 ruv,float dist,float ring,vec3 warm){ float t=uTime; vec3 g=vec3(0.); for(int i=1;i<=4;i++){float o=float(i)*.021;float w=1.-float(i)*.17;vec3 p=texture2D(tR,ruv+vec2(s.x*.03,o)).rgb,q=texture2D(tR,ruv-vec2(s.x*.03,o)).rgb;g+=(max(p.r-p.b*1.25-.18,0.)+max(q.r-q.b*1.25-.18,0.))*w;}
      float br=.35+.9*smoothstep(.38,.62,vnoise(P*vec2(1.3,7.)+vec2(t*.3,t*.5))); g*=smoothstep(.40,.62,uNight);c=mix(c,c*vec3(1.,.80,.42),min(1.,g.x*.7));c+=g*vec3(.40,.215,.06)*br; if(uPath<=0.)return c;
      float iz=1./max(.12,V.z); vec2 a=vec2(-V.x,V.y)*iz, m=uMoonP.xy/-uMoonP.z; float dx=a.x-m.x+s.x*.22, dy=a.y-m.y, wd=.034+.085*smoothstep(-.18,.55,dy)+.02*smoothstep(0.,-.25,dy);
      float path=exp(-dx*dx/(wd*wd))*exp(-dy*dy/(dy<0.?.075:.16)), n=vnoise(P*vec2(1.5,7.5)+vec2(t*.42,-t*.55))*.62+mix(vnoise(P*vec2(6.,26.)-vec2(t*.8,t*1.2)),vnoise(P*vec2(3.4,15.)-vec2(t*.5,t*.7)),smoothstep(5.,14.,dist))*mix(.62,.38,smoothstep(4.,13.,dist)), th=mix(.80,.43,path);
      float d=smoothstep(th,th+.07,n+s.y*.35+ring*.25)*smoothstep(.02,.30,path); c+=uPathC*(d*(.34+.66*path)+path*path*.15)*uPath; return c; }
    void main(){ vec2 P=vW.xz; float t=uTime, sd=(texture2D(tS,(P-vec2(-48.,-64.))/vec2(96.,88.)).r-.5)*8.; sd=max(sd,-3.9); vec3 V=cameraPosition-vW; float dist=length(V); V/=dist; float far=smoothstep(12.,46.,dist);
      vec2 s=vec2(vnoise(P*vec2(1.1,2.4)+t*vec2(.25,.32))-.5,vnoise(P*vec2(1.3,2.7)+9.-t*vec2(.22,.28))-.5)*.42;
      float ring=0.; for(int i=0;i<14;i++){float age=t-rip[i].z;if(rip[i].w<=0.||age<0.||age>4.)continue;vec2 d=P-rip[i].xy;float r=length(d)+.0001,fr=age*1.25,e=exp(-pow((r-fr)*3.2,2.))*exp(-age*1.1)*rip[i].w,k=sin((r-fr)*15.);s+=d/r*k*e*1.4;ring+=max(k,0.)*e;}
      vec2 suv=gl_FragCoord.xy/res, off=s*vec2(.035,.05)*mix(1.,.3,far); float deep=smoothstep(.1,3.6,-sd), sun=treeShade(vW);
      vec3 bed=mix(cShal,cMid,smoothstep(0.,.55,deep)); bed=mix(bed,cDeep,smoothstep(.45,1.,deep)*.75);
      float nr=1.-smoothstep(10.,24.,dist); if(nr>0.){vec2 p=(P+s*.35)*1.9,g=floor(p),f=fract(p);float d1=9.,id=0.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 b=vec2(i,j);vec2 r=b+.5+.36*sin(6.28*vec2(hash21(g+b),hash21(g+b+5.)))-f;r.y*=1.2;float d=length(r);if(d<d1){d1=d;id=hash21(g+b+2.);}}
        float peb=1.-smoothstep(.30+.12*id,.40+.12*id,d1);bed=mix(bed,mix(cPeb2,cPeb,id)*mix(vec3(1.),vec3(.45,.86,1.),deep),peb*.42*nr*(1.-.45*deep));}
      bed*=mix(vec3(.62,.84,.90),vec3(1.),sun);
      float ca=caus((P+s*.35)*.7,t)*(1.-smoothstep(14.,34.,dist))*mix(.25,1.,sun); bed+=cLight*ca*(.03+.13*vnoise(P*.6+t*.1));
      vec3 warm=lamps(vec3(P.x,.05,P.y),vec3(0.,1.,0.)); bed+=vec3(.34,.40,.30)*warm*(1.-.45*deep);
      vec4 k=texture2D(tK,suv+off*.5); k.rgb*=uKoiT*(1.+warm*.8); bed=bed*(1.-k.a)+mix(k.rgb,vec3(.36,.76,.82)*uKoiT*k.a,.08); 
      vec3 rf=texture2D(tR,vR.xy/vR.w+off*vec2(1.,1.3)).rgb;
      float fr=mix(.07,1.,pow(1.-clamp(V.y,0.,1.),2.6)); fr=clamp(fr*.92,.06,.82); vec3 c=mix(bed,rf*vec3(.94,1.,1.),fr);
      c+=smoothstep(.70,.78,vnoise(P*vec2(1.8,8.)+vec2(t*.35,t*.1)))*smoothstep(.55,.75,vnoise(P*vec2(.5,1.1)-t*.08))*.34*smoothstep(8.,18.,dist)*(1.-smoothstep(40.,60.,dist))*sun*uW;
      if(uNight>.3)c=nightWater(c,P,V,s,vR.xy/vR.w+off*vec2(1.,1.3),dist,ring,warm);
      c+=ring*.4*uW; float edge=sd+.05-.30+.05*sin(t*.8+P.x*1.3); c=mix(c,vec3(.93,1.,.97)*(uW+warm*.25),(1.-smoothstep(.03,.12,abs(edge+.10)))*.6); c=mix(c,vec3(.80,.97,.92)*(uW+warm*.25),smoothstep(-.8,.1,sd)*.25);
      gl_FragColor=vec4(aerial(c,dist),1.);
      #include <colorspace_fragment>
    }`})); near.add(water); water.layers.set(NOREFLECT);
  /* what is mostly hidden is drawn after what hides it: water, then the ground under water and grass, then the far land, then the sky. Same picture, far less painted twice */
  water.renderOrder=4; near.getObjectByName('terrain').children.forEach(o=>o.renderOrder=5); far.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.renderOrder=8}); const wu=water.material.uniforms;

  const vcam=new THREE.PerspectiveCamera(); const plane=new THREE.Plane(), cp=new THREE.Vector4(), qv=new THREE.Vector4();
  /* the reflection and the fish are only ever seen in the water, so nothing is painted above its far edge (plus a little, for the ripples' reach) */
  const edge=new THREE.Vector3(); function band(t){ let y=-1; for(const x of[-20,20])y=Math.max(y,edge.set(x,0,-62).project(cam).y); t.scissor.set(0,0,t.width,Math.max(1,Math.min(t.height,Math.ceil((y*.5+.62)*t.height)))); t.scissorTest=true; R.setRenderTarget(t); t.scissorTest=false }
  function reflect(){ const wp=cam.position, look=new THREE.Vector3(0,0,-1).applyQuaternion(cam.quaternion).add(wp); vcam.position.set(wp.x,-wp.y,wp.z); vcam.up.set(0,1,0).applyQuaternion(cam.quaternion); vcam.up.y*=-1; vcam.lookAt(look.x,-look.y,look.z); vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(cam.projectionMatrix);
    wu.mR.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0,1,0),new THREE.Vector3(0,-.04,0)).applyMatrix4(vcam.matrixWorldInverse); cp.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant); const p=vcam.projectionMatrix,e=p.elements;
    qv.set((Math.sign(cp.x)+e[8])/e[0],(Math.sign(cp.y)+e[9])/e[5],-1,(1+e[10])/e[14]); cp.multiplyScalar(2/cp.dot(qv)); e[2]=cp.x;e[6]=cp.y;e[10]=cp.z+1;e[14]=cp.w; vcam.projectionMatrixInverse.copy(p).invert();
    R.setRenderTarget(rRefl);R.clear();band(rRefl);ship?.mirror(true);R.render(scene,vcam);ship?.mirror(false);R.setRenderTarget(null) }

  /* ---------- clouds you climb through ---------- */
  const CT=M.distance.cloudTextures(q), clouds=new THREE.Group(); scene.add(clouds); const VH=()=>Math.max(6,(root.scrollHeight-innerHeight)/innerHeight-1.7); const BASE=46; let TOP=30*VH();
  const cmat=t=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:uniforms({map:{value:t},uA:{value:1},uWarm:{value:0},uHz:{value:.55}}),
    vertexShader:`varying vec2 vU;varying float vD;varying vec3 vE;void main(){vU=uv;vE=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;vec4 v=modelViewMatrix*vec4(position,1.);vD=-v.z;gl_Position=projectionMatrix*v;}`,
    fragmentShader:GLSL+`varying vec2 vU;varying float vD;varying vec3 vE;uniform sampler2D map;uniform float uA,uWarm,uHz;void main(){vec4 c=texture2D(map,vU);if(c.a<.01)discard;vec3 k=mix(cloudHour(c.rgb,uKey.w*1.1*exp(-distance(normalize(vE),uKey.xyz)*3.)),uHaze,smoothstep(60.,420.,vD)*uHz);k=mix(k,k*vec3(1.,.955,.90)+vec3(.02,.015,.0),uWarm*(1.-uNight));gl_FragColor=vec4(k,c.a*uA*smoothstep(5.,16.,vD));
    #include <colorspace_fragment>
    }`}); const mats=CT.map(c=>cmat(c.tex)), pg=new THREE.PlaneGeometry(1,1), CL=[], k2=rng(31), byKind=k=>CT.map((c,i)=>[c,i]).filter(([c])=>c.kind===k).map(([,i])=>i), big=[...byKind('tower'),...byKind('fair'),...byKind('bank')], wisps=byKind('wisp');
  const cloudFade=function(r,s,c,g,mt){const f=this.userData.fade;if(mt.uniforms.uA.value!==f){mt.uniforms.uA.value=f;mt.uniformsNeedUpdate=true}};   // each cloud carries its own opacity: mesh.userData.fade, 0 to 1
  const addC=(i,x,y,z,w,mir)=>{const m=new THREE.Mesh(pg,mats[i]);m.scale.set(mir?-w:w,w/CT[i].aspect,1);m.position.set(x,y,z);m.layers.set(NOREFLECT);m.userData.fade=1;m.onBeforeRender=cloudFade;clouds.add(m);CL.push({m,x,z,w,s:k2.range(.1,.5)});return m};
  for(const m of mats) m.side=THREE.DoubleSide;
  // every cloud exists from the start. The low ones wait just above the opening picture and come down past you as you climb
  const asp0=innerWidth/innerHeight, lid=Math.tan(lerp(66,48,clamp((asp0-.45)/1.1))*Math.PI/360)+.01;
  const placeC=(i,sx,y,d,wr,mir)=>{ const e=lid+.5*wr/CT[i].aspect; if(y<5+d*e){const n=(y-5)/e*k2.range(.62,1); if(n>30)d=n; else {d=Math.min(d,k2.range(30,64));y=5+d*e+k2.range(0,14)}} addC(i,sx*d,y,-d,wr*d,mir) };
  { let n=0; for(let y=26;y<TOP+BASE-24;y+=k2.range(8,14)){ const d=k2()<.22?k2.range(20,34):k2.range(48,190), z=-d, hw=d*.47*Math.max(1,innerWidth/innerHeight)*.95, sd=n++%2?1:-1, w=d*k2.range(.38,.72); placeC(k2()<.14&&wisps.length?k2.pick(wisps):k2.pick(big),sd*hw*k2.range(.35,1.05)/d,y+(d>90?6:0),d,w/d,k2()>.5) } }
  // the sea of cloud at the end: six long banks, pale and far to bright and near, each covering the foot of the one behind
  const sea=[]; { const BT=[M.distance.bankTexture(q,1),M.distance.bankTexture(q,2)]; await nap(); [[430,.07,.70],[250,-.01,.68],[150,-.10,.66],[92,-.19,.62],[40,-.325,.58]].forEach(([d,top,hk],i)=>{ const m0=cmat(BT[i%2]), h=d*hk, X=d*5.2, g=new THREE.PlaneGeometry(X,h); const uv=g.attributes.uv; for(let a=0;a<4;a++)uv.setX(a,uv.getX(a)*X/(h*2048/900)+i*.37);
      m0.vertexShader=m0.vertexShader.replace('vU=uv;','vU=vec2(uv.x+uDrift,uv.y);').replace('varying vec2 vU;','varying vec2 vU;uniform float uDrift;'); m0.uniforms.uDrift={value:0}; m0.uniforms.uWarm=mats[0].uniforms.uWarm; const skirt=new THREE.Mesh(g,m0); skirt.layers.set(NOREFLECT); skirt.frustumCulled=false; skirt.position.z=-d; clouds.add(skirt); sea.push({m:skirt,d,y:d*top-h*.5,h,u:i*.035,s:(i%2?-1:1)*.0011*(1+i*.25)}) }) }

  /* the clouds beside and behind you. The pond's page never looks that way; they are there while you turn to the station: [which, degrees to the left, lower edge and width in degrees, mirrored] */
  const aloft=new THREE.Group(); { const D=400, rad=Math.PI/180, K={tower:byKind('tower'),bank:byKind('bank'),fair:byKind('fair'),wisp:byKind('wisp')}, mt=CT.map(()=>null);
    for(const[k,n,a,lo,w,mir]of[['tower',0,58,9,36,0],['fair',0,84,24,17,1],['fair',1,72,33,11,0],['bank',0,97,8,46,0],['tower',1,124,2,40,1],['fair',1,112,25,10,0],['wisp',0,140,27,26,0],['fair',0,151,17,15,0],['bank',1,166,2,46,1],['tower',0,196,2,36,1],['fair',1,181,20,13,1],['fair',0,214,16,16,0],['bank',0,232,2,42,0],['wisp',0,204,30,24,1]]){
      const i=K[k][n%K[k].length], m=mt[i]||(mt[i]=(()=>{const c=cmat(CT[i].tex);c.side=THREE.DoubleSide;c.uniforms.uHz.value=.24;return c})()), W2=2*D*Math.tan(w*rad/2), H2=W2/CT[i].aspect, o=new THREE.Mesh(pg,m), y=D*Math.tan(lo*rad)+H2*.36; o.scale.set(mir?-W2:W2,H2,1); o.position.set(-Math.sin(a*rad)*D,y,-Math.cos(a*rad)*D); o.rotation.y=a*rad; o.layers.set(NOREFLECT); o.renderOrder=21; aloft.add(o) } aloft.visible=false; scene.add(aloft) }

  /* drifting petals */
  const PN=small?46:110, petals=new THREE.InstancedMesh(new THREE.PlaneGeometry(.13,.13),new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:uniforms({map:{value:F.petalTexture()}}),
    vertexShader:`uniform float uTime;attribute vec4 seed;varying vec2 vU;void main(){vU=uv;float t=uTime*(.35+seed.w*.3)+seed.x*40.;vec3 o=vec3(-15.+mod(seed.x*34.+t*1.1,34.),0.,-16.+seed.z*27.);o.y=.06+mod(seed.y*8.-t*.55,8.);o.x+=sin(t*1.7+seed.y*9.)*.5;o.z+=cos(t*1.3+seed.x*7.)*.4;float a=t*2.+seed.y*6.,b=t*1.4+seed.z*6.;vec3 p=position;p=vec3(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a),0.);p=vec3(p.x,p.y*cos(b),p.y*sin(b));gl_Position=projectionMatrix*viewMatrix*vec4(p+o,1.);}`,
    fragmentShader:GLSL+`uniform sampler2D map;varying vec2 vU;void main(){vec4 c=texture2D(map,vU);if(c.a<.5)discard;gl_FragColor=vec4(toned(c.rgb)*(1.+uNight*.5),1.);
    #include <colorspace_fragment>
    }`}),PN); { const a=new Float32Array(PN*4),z=rng(77);for(let i=0;i<PN*4;i++)a[i]=z();petals.geometry.setAttribute('seed',new THREE.InstancedBufferAttribute(a,4));petals.frustumCulled=false;petals.layers.set(NOREFLECT);near.add(petals) }

  /* ---------- the pond's fish: a drawn skin bent along a spine ---------- */
  load(62); const koiT=await koiImg;
  const SEG=64, X5=[-1,-.49,-.3,0,.3,.49,1], NX=X5.length;
  const skin=(map,v0,v1,o={})=>{const g=new THREE.BufferGeometry(),n=(SEG+1)*NX,ix=[];for(let i=0;i<SEG;i++)for(let j=0;j<NX-1;j++){const a=i*NX+j;ix.push(a,a+1,a+NX,a+1,a+NX+1,a+NX)}g.setIndex(ix);g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2).setUsage(THREE.DynamicDrawUsage));
    const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthTest:false,depthWrite:false,side:THREE.DoubleSide,uniforms:{map:{value:map},tint:{value:new THREE.Vector4(1,1,1,0)},a:{value:1},wl:{value:new THREE.Vector2(-1e5,1)}},vertexShader:`varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:`uniform sampler2D map;uniform vec4 tint;uniform float a;uniform vec2 wl;varying vec2 vU;void main(){vec4 c=texture2D(map,vU);gl_FragColor=vec4(mix(c.rgb,tint.rgb,tint.a),c.a*a*mix(wl.y,1.,smoothstep(wl.x-6.,wl.x+10.,gl_FragCoord.y)));
    #include <colorspace_fragment>
    }`}));m.frustumCulled=false;m.v0=v0;m.v1=v1;return m};
  const px=new Float32Array(SEG+1),py=new Float32Array(SEG+1);
  function bend(m,pts,wide,o){ const n=pts.length-1,P=m.geometry.attributes.position,Uv=m.geometry.attributes.uv; for(let i=0;i<=SEG;i++){const f=i/SEG*n,j=Math.min(n-1,f|0),t=f-j,cr=k=>{const a=pts[Math.max(0,j-1)][k],b=pts[j][k],c=pts[j+1][k],d=pts[Math.min(n,j+2)][k];return .5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t*t*t)};px[i]=cr(0);py[i]=cr(1)}
    const nx=[],ny=[];for(let i=0;i<=SEG;i++){const a=Math.max(0,i-1),b=Math.min(SEG,i+1);let dx=px[a]-px[b],dy=py[a]-py[b],l=Math.hypot(dx,dy)||1,u=i/SEG,w=Math.sin(u*o.k-o.ph)*o.amp*(.12+u*u*.88);nx[i]=-dy/l*w;ny[i]=dx/l*w}for(let i=0;i<=SEG;i++){px[i]+=nx[i];py[i]+=ny[i]}
    for(let i=0;i<=SEG;i++){const a=Math.max(0,i-1),b=Math.min(SEG,i+1);let dx=px[a]-px[b],dy=py[a]-py[b],l=Math.hypot(dx,dy)||1;dx/=l;dy/=l;const u=i/SEG,hb=o.dome?o.dome*Math.sin(Math.PI*clamp(u*1.08+.04))**.7*(u>.8?.2:1):0;
      for(let j=0;j<NX;j++){const v=X5[j],k=i*NX+j,h=hb*Math.max(0,1-(v/.49)**2),x=px[i]-dy*v*wide/2,y=py[i]+dx*v*wide/2;o.flat?P.setXYZ(k,x,(o.y||0)+h,y):P.setXYZ(k,x,y,0);const vv=.5+(o.flip?-v:v)*.5;Uv.setXY(k,1-u,1-lerp(m.v0,m.v1,vv))}} P.needsUpdate=Uv.needsUpdate=true }

  /* koi in the pond */
  const koi=[],NK=small?8:12,kr=rng(3); for(let i=0;i<NK;i++){const a=kr()*TAU,x=kr.range(-3.6,3.6),z=kr.range(-1.5,7),L=kr.range(1.15,1.75),k={x,z,a,v:.4,L,ph:kr()*9,w:kr()*TAU,sw:kr()*9,s:[],kind:i%4};for(let j=0;j<12;j++)k.s.push([x-Math.cos(a)*L*j/11,z-Math.sin(a)*L*j/11]);
    k.shadow=skin(koiT,k.kind/4+.001,(k.kind+1)/4-.001);k.shadow.material.uniforms.tint.value.set(.03,.19,.29,1);k.shadow.material.uniforms.a.value=.24;k.shadow.renderOrder=0;k.m=skin(koiT,k.kind/4+.001,(k.kind+1)/4-.001);k.m.renderOrder=1+i;koiScene.add(k.shadow,k.m);koi.push(k)}
  const food=[],fm=new THREE.InstancedMesh(new THREE.SphereGeometry(small?.07:.045,6,5),new THREE.MeshBasicMaterial({color:'#f3c987'}),24);fm.frustumCulled=false;near.add(fm);const m4=new THREE.Matrix4(); let ptr=null,ri=0;
  const ripple=(x,z,a)=>{ripples[ri].set(x,z,U.time.value,a);ri=(ri+1)%14};
  const school=createSchool({koi,food,ptr:()=>ptr,time:()=>U.time.value,ripple,shore,draw:(k,amp,al,on)=>{ k.m.visible=k.shadow.visible=on; if(!on)return; const o={k:4.5,ph:k.sw,amp,flat:true,dome:.075*k.L,y:-.2}; k.m.material.uniforms.a.value=al;k.shadow.material.uniforms.a.value=.24*al;
    bend(k.m,k.s,k.L*.372,o);for(let j=0;j<12;j++){k.q[j][0]=k.s[j][0]+.22;k.q[j][1]=k.s[j][1]-.16}o.dome=0;o.y=-.75;bend(k.shadow,k.q,k.L*.372,o) }}); koi.forEach(k=>{k.q=k.s.map(p=>[...p])});
  function stepKoi(dt){ school.step(dt,crew.fly.on); fm.count=food.length;food.forEach((f,i)=>fm.setMatrixAt(i,m4.makeTranslation(f.x,.01,f.z)));fm.instanceMatrix.needsUpdate=true }

  /* the one that leaves */
  const FN=36;
  const PM=130,parts=[],dot=(a,b,d)=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),e=g.createRadialGradient(32,32,2,32,32,30);e.addColorStop(0,a);e.addColorStop(.45,b);e.addColorStop(1,d);g.fillStyle=e;g.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t},pt={drop:dot('#fff','rgba(240,252,255,.9)','rgba(200,238,248,0)'),spark:dot('#fffbe6','rgba(255,226,140,.8)','rgba(255,196,84,0)'),petal:F.petalTexture(),leaf:F.leafTexture()};
  const pool=Array.from({length:PM},()=>{const m=new THREE.Mesh(pg,new THREE.MeshBasicMaterial({transparent:true,depthTest:false,side:THREE.DoubleSide}));m.visible=false;m.renderOrder=3;over.add(m);return m});
  const part=o=>{if(parts.length<PM)parts.push(Object.assign({t:0,g:0,r:0,vr:0,vx:0,vy:0},o))};
  const pv=new THREE.Vector3();
  let crew=null, ship=null; const camAt=s=>{const p=clamp(s/mk.hero),k=clamp((s-mk.hero)/Math.max(1,mk.end-mk.hero)),walk=smooth(0,.82,p),rise=smooth(.38,1.02,p);const o=view();return{y:lerp(o.y,3.3,walk)+walk*.5+rise*rise*(BASE-3.8)+k*TOP,z:lerp(o.z,3.4,walk),pitch:lerp(lerp(o.pitch,.13,smooth(.32,.9,p)),-.045,smooth(.86,1,k))}};   // where the camera will be at a given scroll (same sums as journey)
  let ps=null; function stepParts(dt){const dy=ps==null?0:scr-ps;ps=scr;for(let i=parts.length-1;i>=0;i--){const p=parts[i];p.t+=dt;if(p.t>p.life||p.y>H+60){parts.splice(i,1);continue}p.vy+=p.g*dt;p.x+=(p.vx+(p.sw!=null?Math.sin(p.t*1.6+p.sw)*30:0))*dt;p.y+=p.vy*dt+dy*.2;p.r+=p.vr*dt}
    pool.forEach((m,i)=>{const p=parts[i];m.visible=!!p;if(!p)return;const mp=pt[p.n];if(m.material.map!==mp){const had=!!m.material.map;m.material.map=mp;if(!had)m.material.needsUpdate=true}m.position.set(p.x,p.y,0);m.rotation.z=p.r;m.scale.setScalar(p.s);m.material.opacity=Math.min(1,(p.life-p.t)*2.2,p.t*8)})}

  /* the splash: a real 3D crown, column, foam and drops on the water, so perspective and scrolling come free. Everything is preallocated and hidden when idle. */
  const front=new THREE.Scene(), sp={live:false,t:9,s:1,drip:0,acc:0,next:0,bud:0,calm:[],o:new THREE.Vector3()};
  const sU={uT:{value:0},uS:{value:1},uRot:{value:0},uO:{value:sp.o},uCam:{value:new THREE.Vector2(0,1)},uK:{value:new THREE.Vector4()},uKr:{value:0},res:{value:new THREE.Vector2()},cW:col('#ffffff'),cPale:col('#c6f0ee'),cAqua:col('#62c4d4'),cTeal:col('#227c9c')};
  const NOISE=`float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
  const NF=9, crownG=(()=>{const P=[],I=[],tips=[],fin=[],pin=[];for(let i=0;i<NF;i++){const c=(i+rnd(-.36,.36))/NF*TAU,h=[.66,.3,.5,.2,.74,.42,.24,.6,.36][i]*rnd(.85,1.12);tips.push([c,0,clamp(h/.7,.35,1)]);fin.push(new THREE.Vector4(c,rnd(.2,.33),h,rnd(-.34,.34)));pin.push(i%3===0?1:0)}
    const sheet=(na,nv,kind)=>{const b=P.length/3;for(let j=0;j<=nv;j++)for(let i=0;i<=na;i++)P.push(i/na*TAU,j/nv,kind);
      for(let j=0;j<nv;j++)for(let i=0;i<na;i++){const k=b+j*(na+1)+i;I.push(k,k+1,k+na+1,k+1,k+na+2,k+na+1)}};
    sheet(32,24,1);sheet(220,30,0);const g=new THREE.BufferGeometry();g.setIndex(I);g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));sp.tips=tips;sU.uF={value:fin};sU.uPin={value:pin};return g})();
  const sMat=(uni,vs,fs,depth)=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:depth,side:THREE.DoubleSide,uniforms:uni,vertexShader:vs,fragmentShader:NOISE+fs.replace(/}\s*$/,'\n#include <colorspace_fragment>\n}')});
  /* the rim is cut in the fragment shader (tapered necks, beads, soft valleys), so it stays round at any size */
  const crown=side=>new THREE.Mesh(crownG,sMat({...sU,uSide:{value:side}},
    `uniform float uT,uS,uRot;uniform vec3 uO;uniform vec2 uCam;varying vec2 vU;varying float vK,vFace,vR,vLit;
    void main(){float a=position.x,v=position.y,k=position.z,t=uT,A=a+uRot,r,y;
      if(k<.5){float grow=1.-exp(-t*5.),up=smoothstep(0.,.13,t)*(1.-pow(clamp((t-.16)/.74,0.,1.),1.6)),slump=smoothstep(.28,.72,t);
        r=.24+.42*grow+.2*t+.8*pow(v,1.55)*(.35+grow*.5+t*.5)+slump*v*v*.34-.05*sin(v*3.14);r*=1.+.05*sin(a*4.+t*9.)*v+.03*sin(a*7.+2.)*v;r*=1.+(.07*sin(a*6.+1.)+.045*sin(a*11.+3.))*(1.-v)*(1.-v);vR=r;r*=uS;y=uS*up*(v*1.34-v*v*v*.42*slump);}
      else{float up=smoothstep(.04,.26,t)*(1.-smoothstep(.34,.8,t)),cap=clamp((v-.84)/.16,0.,1.);r=uS*(.27*pow(1.-v,2.2)+.06+.006*sin(v*9.-t*20.)+.028*exp(-pow((v-.82)/.1,2.)))*sqrt(max(0.,1.-cap*cap))*smoothstep(.03,.14,t);vR=r;y=v*uS*1.25*up;A=a;}
      vec3 p=uO+vec3(cos(A)*r,y+.01,sin(A)*r);if(k>.5)p.x+=sin(v*4.+1.)*uS*.05*v;vU=vec2(a,v);vK=k;vFace=dot(vec2(cos(A),sin(A)),uCam);vLit=smoothstep(-.5,.9,-cos(A));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    `uniform float uT,uSide,uKr;uniform vec4 uF[${NF}],uK;uniform float uPin[${NF}];uniform vec3 cW,cPale,cAqua,cTeal;varying vec2 vU;varying float vK,vFace,vR,vLit;
    float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
    void main(){float a=vU.x,v=vU.y,t=uT;vec2 q=vec2(cos(a),sin(a));
      if(vK>.5){if(uSide>0.||vFace<0.)discard;vec3 c=mix(cAqua,cPale,smoothstep(.2,.9,v));c=mix(c,cTeal,smoothstep(.5,1.,sin(a+.3))*.55);c=mix(c,cW,max(smoothstep(.7,1.,sin(a+2.5)),smoothstep(.86,1.,v)*.7));
        gl_FragColor=vec4(c,.9*(1.-smoothstep(.55,.8,t)));}
      else{ if((vFace>0.)!=(uSide>0.))discard;
        float Y=v*1.34, base=.33+.085*sin(a*3.+1.)+.055*sin(a*5.+4.), d=Y-base, bead=9., glint=0.;
        float rise=smoothstep(.02,.24,t), back=smoothstep(.3,.66,t);
        for(int i=0;i<${NF};i++){vec4 f=uF[i];float pin=uPin[i]*smoothstep(.2,.36,t), L=f.z*1.08*rise*(1.-.82*back), h=clamp((Y-base)/max(L,.01),0.,1.);
          float x=atan(sin(a-f.x),cos(a-f.x))*vR-f.w*h*h*L;if(abs(x)>.6)continue;
          float tip=base+L, neck=.02+.11*f.y, rad=neck+(f.y-neck)*pow(1.-h,2.4)-pin*.11*exp(-pow((h-.82)/.14,2.));
          float seg=length(vec2(x,Y-clamp(Y,base-.14,tip)))-rad;
          float rb=(.078+.12*f.y*f.z)*(1.-.45*back)*smoothstep(.06,.2,t);vec2 bp=vec2(x,(Y-tip-uPin[i]*max(0.,t-.24)*.55)*.82);float bd=length(bp)-rb;
          d=smin(d,seg,.22);d=smin(d,bd,.035*(1.-pin));bead=min(bead,bd);glint=max(glint,(1.-smoothstep(rb*.22,rb*.42,length(bp-vec2(-.35,.35)*rb)))*step(.01,rb));}
        float aa=fwidth(d)*.9+.002, inside=1.-smoothstep(-aa,aa,d); if(inside<=0.)discard;
        float depth=clamp(-d/.3,0.,1.), hi=clamp(Y/1.0,0.,1.);
        float wob=vn(q*5.+vec2(0.,v*2.-t*2.));
        vec3 c=mix(cTeal,cAqua,smoothstep(.04,.34,v+(wob-.5)*.25));c=mix(c,cPale,smoothstep(.3,.75,v+(wob-.5)*.3));
        float white0=smoothstep(.1,.0,-d);float fl=vn(vec2(a*17.+sin(v*4.+a*3.)*.8,v*1.7-t*4.)), fl2=vn(vec2(a*8.+9.,v*1.2-t*2.5));
        float streak=smoothstep(.55,.85,fl)*smoothstep(.06,.3,v);c=mix(c,cW,streak*.6);c=mix(c,cTeal,smoothstep(.55,.9,fl2)*(1.-smoothstep(.35,.7,v))*.6);
        if(uSide<0.)c=mix(c,cTeal,.5*(1.-.6*hi));else c=mix(c,cAqua,.2*(1.-white0));
        float lw=.02+.065*vLit*smoothstep(.3,.8,vn(q*6.+3.))+.016*smoothstep(.55,.9,vn(q*11.));
        float rimL=(1.-smoothstep(lw*.5,lw+aa,-d))*smoothstep(.12,.3,vn(q*4.+7.)+vLit*.45);
        if(bead<.02){float bs=1.-smoothstep(-.035,.0,bead);c=mix(c,mix(cPale,cTeal,smoothstep(.0,-.09,bead)*.3+.2),.8);rimL=max(rimL,(1.-bs)*vLit);}
        float foot=1.-smoothstep(.02,.16,v+(vn(q*9.+t*3.)-.5)*.26);
        float white=max(max(rimL*.95,glint),foot*.85);c=mix(c,cW,white);
        float al=mix(.96,.72,smoothstep(.1,.6,v));al=mix(al,.9,(1.-depth)*.5);al=max(al,streak*.85);al=max(al,white*.96);al*=smoothstep(0.,.05,v+(vn(q*13.)-.5)*.05);if(bead<.0)al=max(al,.93);
        al*=1.-smoothstep(.5,.9,t); al*=1.-smoothstep(.4,.75,t)*smoothstep(.4,.75,vn(q*6.+vec2(0.,v*2.)))*.85;
        al*=inside;
        if(uSide>0.){al*=mix(.9,.7,smoothstep(.15,.6,v)*(1.-white));if(uKr>0.){vec2 p=gl_FragCoord.xy,e=uK.zw-uK.xy;float s=clamp(dot(p-uK.xy,e)/max(dot(e,e),1.),0.,1.);al*=1.-.84*(1.-smoothstep(uKr*.8,uKr*1.5,length(p-uK.xy-e*s)));}}
        gl_FragColor=vec4(c,al);}}`,side<0));
  const cBack=crown(-1),cFront=crown(1);
  const foam=new THREE.Mesh(new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),sMat(sU,
    `uniform float uS;uniform vec3 uO;varying vec2 vP;void main(){vP=position.xz*3.;gl_Position=projectionMatrix*viewMatrix*vec4(uO+vec3(vP.x*uS,.006,vP.y*uS),1.);}`,
    `uniform float uT;uniform vec3 cW,cPale,cTeal;varying vec2 vP;
    void main(){float t=uT,d=length(vP),an=atan(vP.y,vP.x);vec2 q=vec2(cos(an),sin(an));
      float wob=(vn(q*3.+4.)-.5)*.36+(vn(q*9.+t)-.5)*.13, R=.6+1.5*(1.-exp(-t*1.7)), x=d+wob-R;
      float n=vn(vP*4.2/(1.+t*.7)+3.)*.65+vn(vP*11./(1.+t*.5))*.35, brk=smoothstep(.04,1.15,t);
      float wd=mix(.17,.065,brk)*(.3+1.5*vn(q*4.+11.)), ring=(1.-smoothstep(wd*.55,wd,abs(x)))*smoothstep(brk*.8-.02,brk*.8+.07,n+(vn(q*7.)-.5)*.3);
      float disc=(1.-smoothstep(.62,.8,d+wob*1.6))*smoothstep(t*1.7-.25,t*1.7-.15,n);
      float inner=(1.-smoothstep(.05,.3,abs(x+wd+.16)))*(1.-brk*.7);
      float fl=step(.8,vn(vP*6.5+7.))*smoothstep(R+.7,R+.1,d)*smoothstep(R-.1,R+.2,d)*smoothstep(.15,.3,t)*(1.-smoothstep(.6,1.3,t));
      float white=max(max(ring,disc),fl), al=max(white*.93,inner*.38)*smoothstep(0.,.05,t)*(1.-smoothstep(1.1,1.8,t));
      if(al<.01)discard;gl_FragColor=vec4(mix(cTeal,mix(cPale,cW,smoothstep(-.05,.06,x+disc)),step(.02,white)),al);}`,true));
  const old={uT:{value:9},uS:{value:1},uO:{value:new THREE.Vector3()}}, foam2=new THREE.Mesh(foam.geometry,foam.material.clone()); Object.assign(foam2.material.uniforms,sU,old);
  /* drops, mist, flecks and drips share one instanced draw */
  const DN=small?150:240, dP=new Float32Array(DN*3), dV=new Float32Array(DN*3), dS=new Float32Array(DN*3), dSize=new Float32Array(DN), dAge=new Float32Array(DN), dLife=new Float32Array(DN), dKind=new Uint8Array(DN);
  const dg=new THREE.InstancedBufferGeometry(); dg.setIndex([0,1,2,2,1,3]); dg.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
  const dAttr=[['iP',dP],['iV',dV],['iS',dS]].map(([n,a])=>{const b=new THREE.InstancedBufferAttribute(a,3);b.setUsage(THREE.DynamicDrawUsage);dg.setAttribute(n,b);return b}); dg.instanceCount=DN;
  const drops=new THREE.Mesh(dg,sMat(sU,
    `attribute vec3 iP,iV,iS;uniform vec2 res;varying vec2 vQ;varying vec3 vS;
    void main(){vS=iS;vQ=position.xy;if(iS.x<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}mat4 M=projectionMatrix*viewMatrix;vec4 c=M*vec4(iP,1.),c1=M*vec4(iP+iV*.04,1.);
      vec2 d=(c1.xy/c1.w-c.xy/c.w)*res*.5;float len=length(d),px=iS.x*projectionMatrix[1][1]*res.y*.5/c.w,st=1.;vec2 dir=vec2(0.,1.);
      if(iS.z<.5){px=max(px,1.6);if(len>.01)dir=d/len;st=1.+min(len/(px*1.7),1.9);}else if(iS.z>1.5){dir=vec2(1.,0.);}
      vec2 o=dir*position.x*px*st+vec2(-dir.y,dir.x)*position.y*px*(iS.z>1.5?.45:1.);c.xy+=o/res*2.*c.w;gl_Position=c;}`,
    `uniform float uKr;uniform vec4 uK;uniform vec3 cW,cPale,cAqua,cTeal;varying vec2 vQ;varying vec3 vS;
    void main(){vec2 q=vQ;vec3 c;float al;
      if(vS.z<.5){float d=length(vec2(q.x,q.y/(.72+.28*q.x)));if(d>1.)discard;c=mix(cPale,cTeal,smoothstep(.5,.72,d)*(.35+.65*smoothstep(.3,-.4,q.y)));c=mix(c,cAqua,step(.3,d)*step(q.y,-.1)*.5);c=mix(c,cW,1.-smoothstep(.24,.34,length(q-vec2(.3,.26))));al=1.-smoothstep(.82,1.,d);}
      else if(vS.z<1.5){float d=length(q)+(vn(q*3.+vS.y*9.)-.5)*.5;c=cW;al=smoothstep(1.,.15,d)*.28;if(uKr>0.){vec2 p=gl_FragCoord.xy,e=uK.zw-uK.xy;float s=clamp(dot(p-uK.xy,e)/max(dot(e,e),1.),0.,1.);al*=smoothstep(uKr*.8,uKr*1.8,length(p-uK.xy-e*s));}}
      else{float d=length(q);c=mix(cPale,cW,step(.0,q.y));al=(smoothstep(.5,.66,d)*smoothstep(1.,.86,d))+(1.-smoothstep(.2,.34,d));}
      gl_FragColor=vec4(c,al*vS.y);}`,false));
  scene.add(cBack,foam,foam2); front.add(cFront,drops); cFront.renderOrder=1; drops.renderOrder=2; foam.renderOrder=foam2.renderOrder=-1;
  const sMesh=[cBack,cFront,foam,foam2,drops]; for(const m of sMesh){m.frustumCulled=false;m.visible=false} cBack.layers.set(NOREFLECT); foam.layers.set(NOREFLECT); foam2.layers.set(NOREFLECT);
  const drop=(kind,x,y,z,vx,vy,vz,size,life,delay=0)=>{const i=sp.next;sp.next=(i+1)%DN;dP.set([x,y,z],i*3);dV.set([vx,vy,vz],i*3);dSize[i]=size;dKind[i]=kind;dAge[i]=-delay;dLife[i]=life;dS[i*3]=0};
  function launch(k,power,exact){ let x=k.x,z=k.z; const at=()=>pv.set(x,0,z).project(cam); if(!exact)for(let i=0;i<40&&(.5-at().y*.5)>.84;i++)z-=.2; if(!exact)for(let i=0;i<20&&Math.abs(at().x)>.74;i++)x*=.92;   // keep the base where it can be seen
    if(calm){for(const a of[.6,.32]){const i=ri;ripple(x,z,a);sp.calm.push({i,age:a>.5?.25:0,z:ripples[i].z-=a>.5?.25:0})}return}
    const s0=sp.s, ppu=H*.5*cam.projectionMatrix.elements[5]/Math.max(2,cam.position.distanceTo(pv.set(x,0,z))), s=sp.s=clamp((small?62:100)/ppu,.45,1.5)*power;
    if(sp.live&&sp.t<1.8){old.uT.value=sp.t;old.uS.value=s0;old.uO.value.copy(sp.o)}   // the ring from the last one finishes fading where it was
    sp.o.set(x,0,z);sp.t=0;sp.live=true;sp.rip=0;sp.bud=7;sp.col=false;sp.drip=power<.9?1.1:0;sU.uS.value=s;sU.uRot.value=rnd(0,TAU);const v=Math.sqrt(s), n=small?.65:1;
    for(let i=0;i<76*n*power;i++){const tip=sp.tips[i%NF],a=tip[0]+sU.uRot.value+rnd(-.2,.2),c=Math.cos(a),q=Math.sin(a),big=Math.random()<.16,out=rnd(.5,2.1)*s,h=rnd(.35,.95)*s*(.6+tip[2]*.5);
      drop(0,x+c*s*rnd(.6,.9),h*.7,z+q*s*rnd(.6,.9),c*out,rnd(1.6,4.6)*v,q*out,s*(big?rnd(.065,.095):rnd(.014,.048)),2,rnd(.05,.2))}
    for(let i=0;i<22*n;i++){const a=rnd(0,TAU),r=rnd(.1,.8)*s;drop(1,x+Math.cos(a)*r,rnd(.1,.6)*s,z+Math.sin(a)*r,Math.cos(a)*rnd(.3,1.1)*s,rnd(.4,1.6)*v,Math.sin(a)*rnd(.3,1.1)*s,s*rnd(.14,.34),rnd(.4,.85),rnd(0,.14))} }
  const RIP=[[0,1.7],[.16,1.15],[.4,.95],[.7,.7],[1.02,.5]], fw=new THREE.Vector3();
  function stepSplash(dt){ for(let i=sp.calm.length-1;i>=0;i--){const c=sp.calm[i],r=ripples[c.i];c.age+=dt;if(r.z!==c.z){sp.calm.splice(i,1);continue}c.z=r.z=U.time.value-c.age;if(c.age>4){r.w=0;sp.calm.splice(i,1)}}
    if(!sp.live)return; const t=sp.t+=dt, o=sp.o, s=sp.s; sU.uT.value=t; sU.res.value.set(W,H); sU.uCam.value.set(cam.position.x-o.x,cam.position.z-o.z).normalize();
    while(sp.rip<RIP.length&&t>=RIP[sp.rip][0]){const[,a]=RIP[sp.rip++];ripple(o.x+rnd(-.1,.1)*s,o.z+rnd(-.1,.1)*s,a*Math.min(1,s+.2))}
    if(!sp.col&&t>.3){sp.col=true;for(let i=0;i<7;i++)drop(0,o.x+rnd(-.08,.08)*s,s*rnd(.95,1.45),o.z+rnd(-.08,.08)*s,rnd(-.5,.5)*s,rnd(.3,2.2)*Math.sqrt(s),rnd(-.4,.4)*s,s*(i<2?rnd(.065,.085):rnd(.025,.055)),2,rnd(0,.08))}
    if(t<sp.drip&&fly.on&&fK.visible){sp.acc+=dt*(small?38:60)*(1-t/sp.drip);cam.getWorldDirection(fw);const depth=(o.x-cam.position.x)*fw.x+(.6-cam.position.y)*fw.y+(o.z-cam.position.z)*fw.z;
      while(sp.acc>1){sp.acc--;const i=(Math.random()*FN*.85)|0,p=fly.s[i];pv.set((p[0]+rnd(-14,14))/W*2-1,1-(p[1]+rnd(-6,14))/H*2,.5).unproject(cam).sub(cam.position).normalize();pv.multiplyScalar(depth/pv.dot(fw)).add(cam.position);if(pv.y>.05)drop(0,pv.x,pv.y,pv.z,rnd(-.25,.25),rnd(-.6,.3),rnd(-.15,.15),rnd(.014,.042)*Math.max(.7,s),1.4)}}
    let any=false; for(let i=0;i<DN;i++){ if(dLife[i]<=0)continue; const j=i*3; dAge[i]+=dt; const age=dAge[i]; if(age<0){any=true;continue} if(age>dLife[i]){dLife[i]=0;dS[j]=0;continue} any=true; const k=dKind[i];
      if(k<2){const drag=k?Math.exp(-dt*3):1;dV[j]*=drag;dV[j+1]=dV[j+1]*drag-(k?1.2:9.5)*dt;dV[j+2]*=drag;dP[j]+=dV[j]*dt;dP[j+1]+=dV[j+1]*dt;dP[j+2]+=dV[j+2]*dt}
      if(k===0&&dP[j+1]<0&&dV[j+1]<0){ dKind[i]=2;dP[j+1]=.008;dAge[i]=0;dLife[i]=rnd(.24,.4);dSize[i]*=1.7; if(sp.bud>0&&dSize[i]>.075*s){sp.bud--;ripple(dP[j],dP[j+2],.26)} }
      const kk=dKind[i], u=dAge[i]/dLife[i]; dS[j]=kk===2?dSize[i]*(.8+u*1.5):kk===1?dSize[i]*(1+u*1.3):dSize[i]; dS[j+1]=kk===1?Math.min(1,dAge[i]*12)*(1-u):kk===2?(1-u)*.9:Math.min(1,(1-u)*4); dS[j+2]=kk }
    for(const a of dAttr)a.needsUpdate=true;
    sp.live=any||t<1.85; { if(fly.on&&fK.visible&&t<1){const S=fly.s,k=R.getPixelRatio(),B=R.domElement.height;sU.uK.value.set(S[0][0]*k,B-S[0][1]*k,S[18][0]*k,B-S[18][1]*k);sU.uKr.value=Math.hypot(S[1][0]-S[0][0],S[1][1]-S[0][1])*(FN-1)*.085*k}else sU.uKr.value=0 } const c=t<.96&&near.visible; cBack.visible=cFront.visible=c; foam.visible=t<1.8&&near.visible; old.uT.value+=dt; foam2.visible=old.uT.value<1.8&&near.visible; drops.visible=any&&near.visible }
  const hour=nightfall({scene,near,sky,wu,spots:{hut,farm,stone,pagoda},small,calm,ripple,cam,splash:sU,pool});   // day, dusk and night: parts/night.js
  /* ---------- the journey ---------- */
  const st={p:0,q:0,gate:0},mk={}; let scr=scrollY,mx=0,cmx=0,my=0,cmy=0;
  function marks(){const g=document.getElementById('gate'),t=g.getBoundingClientRect().top+scrollY;mk.hero=document.getElementById('top').offsetHeight-H;mk.gate=t+g.offsetHeight/2-H/2;mk.gh=g.offsetHeight;mk.end=Math.max(1,root.scrollHeight-H);crew?.marks()}
  function resize(){W=cv.clientWidth||innerWidth;H=cv.clientHeight||innerHeight;small=W<700;const d=Math.min(devicePixelRatio||1,small?1.75:1.5,Math.max(1,Math.sqrt(2.6e6/(W*H))))*quality;   // big high-density screens (4K on Windows) would otherwise draw three times the pixels for no visible gain
    R.setPixelRatio(d);R.setSize(W,H,false);const w=Math.round(W*d),h=Math.round(H*d);rRefl.setSize(w>>1,h>>1);rKoi.setSize(Math.round(w*.75),Math.round(h*.75));wu.res.value.set(w,h);cam.aspect=W/H;cam.fov=lerp(66,48,clamp((cam.aspect-.45)/1.1));cam.updateProjectionMatrix();far.userData.slide(-14*smooth(1.05,1.5,cam.aspect));ocam.right=W;ocam.bottom=H;ocam.top=0;ocam.left=0;ocam.updateProjectionMatrix();marks();hour.resize();n=0}
  function journey(){ const p=st.p=clamp(scr/mk.hero),k=st.q=clamp((scr-mk.hero)/Math.max(1,mk.end-mk.hero));st.gate=smooth(mk.gate-mk.gh*.34,mk.gate+mk.gh*.22,scr);
    const walk=smooth(0,.82,p),rise=smooth(.38,1.02,p); const o=view(); cam.position.set(cmx*.55*(1-p)+o.x*(1-walk),lerp(o.y,3.3,walk)+walk*.5+rise*rise*(BASE-3.8)+k*TOP-cmy*.12*(1-p),lerp(o.z,3.4,walk));
    const pitch=lerp(lerp(o.pitch,.13,smooth(.32,.9,p)),-.045,smooth(.86,1,k)); cam.rotation.set(pitch,-cmx*.02*(1-p)+o.yaw*(1-walk),0,'YXZ'); cam.updateMatrixWorld();
    const open=smooth(.02,.62,p); for(const t of trees){t.o.position.x=t.x+t.side*open*4.2;t.o.rotation.z=-t.side*open*.07;t.o.visible=cam.position.z>t.z-5}
    near.visible=cam.position.y<130; const alt=clamp(p*.08+k*.95); sky.material.uniforms.uAlt.value=alt; for(const m of mats)m.uniforms.uWarm.value=smooth(.72,1,k)*.8;
    sea.forEach(b=>{ const rise=smooth(.40+b.u,.80+b.u,k); b.m.visible=k>.38; b.m.position.y=cam.position.y+b.y-(1-rise)*(b.d*(lid+.12)+b.y+b.h*.5)*1.02; b.m.material.uniforms.uDrift.value=U.time.value*b.s });   // the banks well up from below the frame, far ones first
    for(const c of CL){const hw=c.z*-.5*cam.aspect+c.w;let x=c.x+U.time.value*c.s;x=((x+hw)%(hw*2)+hw*2)%(hw*2)-hw;c.m.position.x=x} }
  /* the board is the way onward: the page's "Scroll to learn more" link lies over it, unseen, and follows it as it sways */
  const more=document.querySelector('.more'); let hot=false,was4=''; for(const[e,v]of[['pointerenter',1],['pointerleave',0],['focus',1],['blur',0]])more.addEventListener(e,()=>{hot=!!v&&(e!=='focus'||more.matches(':focus-visible'))});
  function overSign(){ const b=!bd&&st.p<.025?ship.box(cam,W,H):null; root.classList.toggle('open',!!b); if(!b){hot=false;return} const k=b.map(Math.round).join(); if(k===was4)return; was4=k; const[l,t,r,d]=b.map(Math.round); more.style.setProperty('--x',l+'px');more.style.setProperty('--y',t+'px');more.style.setProperty('--w',r-l+'px');more.style.setProperty('--h',d-t+'px') }
  ship=await createShip({q,small,cam,calm,home:()=>({...view(),...camAt(0)})}); scene.add(ship.o); root.classList.add('flown');   // it carries the name; the words in the page stay for screen readers and search

  /* behind you, where the pond's page never looks: the country station (parts/station.js) and the train to the photography gallery. ../ride/ride.js asks for it.
     The station has a space of its own; toHere/fromYard turn one into the other, and both are drawn into one picture while you turn round */
  const yard=new THREE.Scene(), bcam=new THREE.PerspectiveCamera(); bcam.rotation.order='YXZ'; bcam.layers.enable(NOREFLECT); let stop=null, car=null, bd=null, building=null; const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)), mix=(a,b,k)=>({x:lerp(a.x,b.x,k),y:lerp(a.y,b.y,k),z:lerp(a.z,b.z,k),yaw:a.yaw+(b.yaw-a.yaw)*k,pitch:lerp(a.pitch,b.pitch,k)}), eu=new THREE.Euler(0,0,0,'YXZ');
  let hurry=false; const rest_=async()=>{ do await (hurry||!window.requestIdleCallback?new Promise(r=>setTimeout(r,hurry?0:40)):new Promise(r=>requestIdleCallback(()=>r(),{timeout:300}))); while(!hurry&&(performance.now()-moved<900||Math.abs(scrollY-scr)>2)&&(await new Promise(r=>setTimeout(r,120)),true)) };   // the station is put together in the quiet moments between pictures, or at once when you are waiting for it. Never while you scroll
  const station=(train=true)=>building=(building||Promise.resolve()).then(async()=>{ if(stop&&car&&car.sent)return;   /* all there already: off you go */ if(!stop){ const S=await createStation({q:fine,far:far.clone(),nap:rest_}), hill=await createHillside({q:fine,nap:rest_}); for(const o of[...hill.children]){ o.position.set(VIEW.x-o.position.x,o.position.y,VIEW.z+BACK-o.position.z); o.rotation.y+=Math.PI; S.o.add(o) } { /* the trees here throw their shade too, and the sun comes through them over the steps and beside the platform */ const B=[-50,-34,112,92]; S.shade.map=await leafShade(crowns(S.o),B,rest_); S.shade.box.set(...B); await rest_();
      const at_=(x,z,w,k)=>[VIEW.x-x,VIEW.z+BACK-z,w,k]; yardRays=sunRays([at_(-27,11,1.8,.85)],{y:.6,top:15}); S.o.add(yardRays) } S.o.updateMatrixWorld(true); stop=S; yard.add(stop.o) } if(train&&!car){ car=await trainSoon(rest_,fine); car.o.position.y=FLOOR; car.o.visible=false; yard.add(car.o); await rest_() } await settled(); if(car)thanks(); sync(); const bits=[...stop.o.children,...car?car.o.children:[]]; const make=o=>{ stop.on(); let p; try{ p=R.compileAsync(o,bcam,yard) }finally{ stop.off() } return Promise.race([p,new Promise(r=>setTimeout(r,4000))]) }; for(const o of bits){ if(hurry)break; await make(o); await rest_() } if(hurry)await make(yard);
    /* its pictures one at a time as well */ { const seen=new Set(); for(const o of bits){ const L=[]; o.traverse(m=>{ for(const u of Object.values(m.material?.uniforms||{})){ const t=u.value; if(t?.isTexture&&!t.isRenderTargetTexture&&t.image&&!seen.has(t)){ seen.add(t); L.push(t) } } }); for(const t of L){ R.initTexture(t); if(!hurry&&(t.image.width||0)*(t.image.height||0)>6e4)await rest_() } } }
    { const c=[]; yard.traverse(o=>{if(o.isMesh&&o.frustumCulled){o.frustumCulled=false;c.push(o)}}); const v=car&&car.o.visible; if(car)car.o.visible=true; const rt1=Object.assign(new THREE.WebGLRenderTarget(8,8,{colorSpace:THREE.SRGBColorSpace}),{isXRRenderTarget:true}), all=[...stop.o.children,...car?[car.o]:[]], was=all.map(o=>o.visible); if(!stop.sent){ for(let i=0,by=hurry?2:1;i<all.length;i+=by){ all.forEach((o,k)=>o.visible=k>=i&&k<i+by&&(was[k]||o===car?.o)); stop.on(); R.setRenderTarget(rt1); R.render(yard,bcam); R.setRenderTarget(null); stop.off(); all.forEach((o,k)=>o.visible=was[k]); await rest_() } stop.sent=true } rt1.dispose(); if(car){car.o.visible=v;car.sent=true} c.forEach(o=>o.frustumCulled=true) } });   // everything is sent to the graphics chip now, not in the middle of the turn
  function sync(){ eu.setFromQuaternion(cam.quaternion); const h=toHere({x:cam.position.x,y:cam.position.y,z:cam.position.z,yaw:eu.y,pitch:eu.x}); bcam.position.set(h.x,h.y,h.z); bcam.rotation.set(h.pitch,h.yaw,0); bcam.fov=cam.fov;bcam.aspect=cam.aspect;bcam.near=cam.near;bcam.far=cam.far;bcam.updateProjectionMatrix();bcam.updateMatrixWorld() }
  const hourPic=()=>'mid-'+(h=>h<.15?'day':h<.38?'gold':h<.66?'dusk':'night')((v=>isNaN(v)?.51:v)(parseFloat((()=>{try{return localStorage.getItem('pond-hour')}catch(e){}})())))+(small?'-s':'');
  const board=async o=>{ hurry=true; await station(); stop.hour(hourPic()); const a={x:cam.position.x,y:cam.position.y,z:cam.position.z,...(eu.setFromQuaternion(cam.quaternion),{yaw:wrap(eu.y),pitch:eu.x})}; bd={...o,a,t:0,f:0,mist:!!o.mist&&st.p>.12&&o.mist}; ship.moor(true) }, unboard=()=>{ bd=null;fov0();ship.moor(false) }, rest=()=>{ if(bd)bd.off=true }, fov0=()=>{ if(wide){cam.fov=wide;wide=0;cam.updateProjectionMatrix()} }; let wide=0;
  const begin=o=>{ bd={...o,back:true,t:0,f:0}; if(held)up() }, finish=()=>{ bd=null; ship.o.visible=true; if(held)up() };
  /* PAN: how long the turn to the station takes. OUT: how far behind your usual place by the pond the train stops */
  const PAN=2.5, OUT=4.4, slow_=t=>.5-.5*Math.cos(Math.PI*clamp(t));
  function trip(dt){ const b=bd; if(b.f++<2)dt=0; const t=b.t+=dt*b.pace; eu.setFromQuaternion(cam.quaternion); const home={x:cam.position.x,y:cam.position.y,z:cam.position.z,yaw:wrap(eu.y),pitch:eu.x}; let p;
    if(b.back){ /* the train draws up beside the pond, the doors open and you walk straight out to it */
      const at=clamp(t/1.15), open=smooth(.98,1.36,t), w=slow_((t-1.12)/1.2), dz=OUT*w; p={x:home.x-8*Math.pow(1-at,2.4),y:home.y,z:home.z+OUT-dz,yaw:home.yaw*w,pitch:home.pitch}; b.hold=t<1.0; b.step({at,open,dz}); if(w>=1){ bd=null; b.done(); return } }
    else { const V=fromYard(VIEW); V.yaw=wrap(V.yaw); if(V.yaw<0)V.yaw+=TAU; const g=stepIn(t,{x:VIEW.x,y:VIEW.y-FLOOR,z:VIEW.z,yaw:VIEW.yaw,pitch:VIEW.pitch}); const off=Math.max(0,t-IN); onTrack(car,g.s+6*off*off,2*CAR.X+CAR.GAP); /* it leaves with you */ car.o.visible=g.s<84&&!b.away; car.door(g.open);
      const q=fromYard({x:g.x,y:g.y+FLOOR,z:g.z,yaw:g.yaw,pitch:g.pitch}); /* one level turn to the left, and the walk to the doors begins before it ends, so nothing stops or turns back */ if(t<PAN+.2){ if(b.mist){ const v=t<.4?smooth(0,.38,t):1-smooth(.5,1.1,t); b.mist(v); p=t<.42?b.a:mix({...V,yaw:V.yaw-1.1},V,slow_((t-.4)/2.7)) }
        else { p=mix(b.a,V,slow_(t/PAN)) } for(const c of['x','y','z','pitch'])p[c]+=q[c]-V[c]; p.yaw+=wrap(q.yaw-V.yaw) }
      else p=q;
      if(g.turn>0||wide){ wide=wide||cam.fov; const S=b.scale(W,H); cam.fov=lerp(wide,2*Math.atan(H/(2*S*CAR.D))*180/Math.PI,g.turn); cam.updateProjectionMatrix() }
      if(t>IN&&!b.in){ b.in=true; b.aboard() } if(t>IN+.45*b.pace)b.away=true; const d=Math.max(0,t-IN); if(d>0)p=fromYard({x:6*d*d,y:FLOOR+CAR.EYE,z:CAR.D-CAR.Z,yaw:0,pitch:0}); if(d>.16&&!b.off_){ b.off_=true; b.through() } }
    cam.position.set(p.x,p.y,p.z); eu.set(p.pitch,p.yaw,0); cam.quaternion.setFromEuler(eu); cam.updateMatrixWorld(); b.yaw=Math.abs(wrap(p.yaw)); sync() }
  R.debug.checkShaderErrors=Q.has('check');   // asking for each shader's report makes the page wait for the graphics chip the first time it is used
  R.autoClear=false; let last=0,slow=0,fr=0,n=0,avg=.016,was=0,tries=0,from=1,fixed=false,redo=false,thin=0; 
  /* solid things are drawn nearest first, so nothing is painted only to be covered (same picture, less work) */
  R.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id);
  function draw(){ if(bd&&bd.off)return; rays.visible=rayHour(U.night.value)>.01; if(yardRays)yardRays.visible=rays.visible; const hf=Math.atan(Math.tan(cam.fov*Math.PI/360)*cam.aspect), away=bd&&bd.yaw>Math.PI/2+hf*.98, yon=bd&&stop&&(bd.yaw+hf>(bd.back?1.3:.72)||cam.position.z>21), pond=!away&&!(bd&&bd.yaw>1.1)&&near.visible&&cam.position.y<60&&st.p<.98; R.info.reset(); if(pond){ if(n++%((performance.now()-moved<160?3:2)+(LIGHT?1:0))===0)reflect(); R.setRenderTarget(rKoi);R.setClearColor(0,0);R.clear();band(rKoi);R.render(koiScene,cam);R.setRenderTarget(null);R.setClearAlpha(1)} R.clear(); aloft.visible=!!bd&&!bd.back; if(aloft.visible)aloft.position.copy(cam.position); if(away){ R.render(sky,cam); R.render(aloft,cam) } else R.render(scene,cam); if(yon){stop.on();R.render(yard,bcam);stop.off()} if(away)return; R.clearDepth();R.render(over,ocam);if(sp.live)R.render(front,cam) }
  R.info.autoReset=false; R.setClearColor(PAL.skyMid,1);
  let away_=false,skip=0,moved=0; addEventListener('blur',()=>{away_=true}); addEventListener('focus',()=>{away_=false}); addEventListener('scroll',()=>{moved=performance.now()},{passive:true});   // beside another window it draws every second picture, so several open at once do not slow each other down
  function tick(now){ if(held&&!redo&&(tr.end?tr.idle++>1:(tr.odd^=1))){ if(tr.end)settle(now); else requestAnimationFrame(tick); return }   // behind the train the country outside its windows must run smoothly: every second picture while this computer is being timed, none after that
    if(away_&&!held&&!bd&&now-moved>600&&(skip^=1)){requestAnimationFrame(tick);return} if(held)tr.s=performance.now(); if(redo){redo=false;resize()}   // a new size wipes the canvas, so it happens just before drawing, never after
    const dt=Math.min(.05,(now-last)/1000||.016);last=now;if(!calm)U.time.value+=dt;scr+=(scrollY-scr)*(calm?1:1-Math.exp(-dt*15));if(Math.abs(scrollY-scr)<.05)scr=scrollY;cmx+=(mx-cmx)*(1-Math.exp(-dt*2.5));cmy+=(my-cmy)*(1-Math.exp(-dt*2.5));
    journey(); if(bd)trip(dt); hour.tick(dt,st.p);if(st.p<1)stepKoi(calm&&fr>2?0:dt);crew.step(calm?.05:dt);stepSplash(dt);stepParts(dt);ship.tick(U.time.value,held||bd&&bd.hold?0:dt,st.p,st.q,cmx,hot);draw();overSign();ship.sharp(dt,W,H,!bd);root.classList.toggle('away',st.p>.025);
    if(held)return settle(now);
    fr++;if(!calm&&!fixed&&!away_&&!window.__clip&&document.visibilityState==='visible'&&fr>40){avg+=(dt-avg)*.04;slow=slow*.96+(dt>.024?1:0)*.04;if(was&&fr>150){if(avg>was*.97){if(tries++){quality=from;fixed=true;redo=true;was=0}else{quality*=.88;fr=0;redo=true}}else{was=0;tries=0;fr=0;try{sessionStorage.setItem(KEY,quality)}catch(e){}}}else if(!was&&(slow>.6&&quality>.45||fr>100&&avg>.0185&&quality>.5)){from=quality;was=avg;quality*=slow>.6&&quality>.62?.74:.88;slow=0;fr=0;redo=true}
      /* still too slow with the softest picture: fewer blades of grass, and if even that crawls, the picture version */
      else if(!was&&fr>140&&quality<=.6&&avg>.03&&!thin){thin=1;fr=0;near.traverse(o=>{if(o.name==='grass'&&o.isMesh)o.geometry.setDrawRange(0,Math.floor(o.geometry.index.count/6)*3)});petals.visible=false}else if(thin&&fr>140&&avg>.045&&!bd){still();cv.remove();return}} requestAnimationFrame(tick) }
  /* while the loading picture is up: draw as usual out of sight and time what a picture really costs this device (the screen's own rhythm hides that), then
     keep the finest one that leaves room to spare. Only then does the curtain go up and the ship arrive */
  let held=true; const T0=performance.now(), GOOD=14, SHOWN=1100, tr={n:0,a:[],s:0,ms:{},end:0,idle:0,odd:0}, gl=R.getContext(), dot1=new Uint8Array(4), KEY='pond-fit:'+[W>>5,H>>5,devicePixelRatio].join('x'), KNOWN=(()=>{try{return +sessionStorage.getItem(KEY)||+localStorage.getItem(KEY)||0}catch(e){return 0}})();
  function settle(now){ const next=()=>requestAnimationFrame(tick), go=v=>{quality=v;redo=true;tr.n=0;tr.idle=0;tr.a=[]}, done=v=>{if(v!==quality)go(v);tr.end=now+90;load(100);try{sessionStorage.setItem(KEY,v);if(v===1)localStorage.setItem(KEY,1)}catch(e){}};   // only the best answer is remembered for the next visit: a busy moment must not leave you with a softer picture
    if(!tr.end&&(KNOWN||PW.k<.55))done(KNOWN||1);   // tried before, or so quick that there is nothing to find out
    if(!tr.end){ gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,dot1); if(tr.n++>1)tr.a.push(performance.now()-tr.s); const late=now>T0+1600;
      if(tr.a.length>=6||late){ const a=tr.a,b=[]; for(let i=0;i+1<a.length;i+=2)b.push((a[i]+a[i+1])/2); b.sort((x,y)=>x-y); const m=tr.ms[quality]=b.length?b[b.length>>2]:0, least=LIGHT?.5:devicePixelRatio>1.4?.8:.9;
        if(calm||quality===1&&(m<=GOOD||!m))done(1);
        else if(quality===1&&(late||m>GOOD*1.7))done(least);   // plainly too much for it: no need to look twice
        else if(quality===1)go(.7);
        else { const c1=tr.ms[1], per=(c1-m)/(1-.49); done(per<.5?1:clamp(Math.sqrt(Math.max(0,GOOD-(c1-per))/per),least,1)) } } return next() }
    if(now<tr.end||now<SHOWN)return next();
    /* the page can be shown. If you come by train it goes on with the arrival, which begins once the train is among the cherry trees */
    if(!tr.told){ tr.told=1; performance.mark('pond-ready'); const g=window.__ride; if(g&&g.arrive){ if(!g.walks()){ up(); g.leave() } else g.arrive({begin,finish}).catch(()=>{finish();g.leave(true)}) } else up() } return next() }
  function up(){ held=false;fr=0;root.classList.add('ready'); if(window.__ride&&!calm&&!navigator.connection?.saveData){ const wait=ms=>setTimeout(()=>{ if(bd||stop)return; if(document.hidden||Math.abs(scrollY-scr)>2||st.p<.025&&!ship.said)return wait(700); station().then(()=>stop.hour(hourPic())) },ms); wait(5200) } }   // never while the board is saying its lines
  const ray=new THREE.Raycaster(),wp=new THREE.Plane(new THREE.Vector3(0,1,0),0),hit=new THREE.Vector3(),toPond=(x,y)=>{if(st.p>.5)return null;ray.setFromCamera({x:x/W*2-1,y:1-y/H*2},cam);return ray.ray.intersectPlane(wp,hit)&&shore(hit.x,hit.z)<-.1&&hit.z>-14?{x:hit.x,z:hit.z}:null};
  addEventListener('pointermove',e=>{mx=e.clientX/W*2-1;my=e.clientY/H*2-1;const c=toPond(e.clientX,e.clientY);if(c){if(!ptr||Math.hypot(ptr.rx-c.x,ptr.rz-c.z)>.6){ripple(c.x,c.z,.38);ptr={rx:c.x,rz:c.z}}ptr.x=c.x;ptr.z=c.z;ptr.t=U.time.value}},{passive:true});
  const tap=e=>{if(e.target.closest('a,button,.on-cloud,#hour'))return;const c=toPond(e.clientX,e.clientY);if(c){ripple(c.x,c.z,1.3);for(let i=0;i<5;i++){const x=c.x+rnd(-.5,.5),z=c.z+rnd(-.5,.5);if(food.length<24&&shore(x,z)<-.5&&z>-6)food.push({x,z})}}
    else if(!calm)for(let i=0;i<14;i++)part(st.p<.8?{n:e.clientX<W/2?'petal':'leaf',x:e.clientX+rnd(-40,40),y:e.clientY+rnd(-30,30),vx:rnd(-70,90),vy:rnd(-40,60),s:rnd(12,24),r:rnd(0,6),vr:rnd(-3,3),life:rnd(3,6),sw:rnd(0,6)}:{n:'drop',x:e.clientX,y:e.clientY,vx:rnd(-130,130),vy:rnd(-130,130),s:rnd(5,14),life:rnd(.5,1.2)})};
  /* a finger is read directly: iPhones send no click for a tap on plain scenery. A swipe, a long press or a second finger is not a tap */
  let fd=null,ft=-1e4; addEventListener('pointerdown',e=>{if(e.pointerType==='touch')fd=e.isPrimary?{x:e.clientX,y:e.clientY,t:e.timeStamp}:null},{passive:true}); addEventListener('pointercancel',()=>{fd=null});
  addEventListener('pointerup',e=>{if(e.pointerType!=='touch'||!fd)return;const d=fd;fd=null;if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<12&&e.timeStamp-d.t<500){ft=performance.now();tap(e)}});
  addEventListener('click',e=>{if(performance.now()-ft>800)tap(e)});
  let rz;addEventListener('resize',()=>{ if((cv.clientWidth||innerWidth)===W&&(cv.clientHeight||innerHeight)===H){marks();return}   // a phone's toolbar sliding away is not a new size: rebuilding the picture for it would stutter mid-scroll
    resize();clearTimeout(rz);rz=setTimeout(()=>{paintClouds();for(const h of hosts)moonlight(h.firstElementChild.firstElementChild)},180)});new ResizeObserver(()=>marks()).observe(document.body);cv.addEventListener('webglcontextlost',e=>{e.preventDefault();still()});
  cv.addEventListener('webglcontextrestored',()=>{let ok=false;try{ok=Date.now()-(+sessionStorage.getItem('pond-back')||0)>30000;sessionStorage.setItem('pond-back',Date.now())}catch(e){} if(ok)location.reload()});   // iPhones drop the picture of a tab left in the background; bring it back
  crew=createCreatures({scene,cam,koi,st,calm,q,part,launch,splash:sp,clouds:CT,CL,mats,camAt,view:()=>[W,H],scroll:()=>scr,settle:school.settle,cloudFade,get small(){return small}}); const {fly,fK}=crew;
  await settled(); await window.__ride?.hold?.(); load(70); U.time.value=20;quality=.14;resize();journey();hour.tick(0,st.p);
  /* build every shader side by side before anything is drawn, for the screen and for the mirror, so the page never freezes on one (Windows is slowest at this) */
  try{ R.setRenderTarget(rRefl); const mirror=R.compileAsync(scene,cam); R.setRenderTarget(null); await Promise.race([Promise.all([mirror,...[scene,over,front].map(s=>R.compileAsync(s,cam))]),new Promise(r=>setTimeout(r,8000))]) }catch(e){ R.setRenderTarget(null) }
  /* its pictures go to the graphics chip a few at a time: all in one go, the arriving train stood still for a moment on a big screen */
  { const seen=new Set(); let n=0; for(const s of[scene,over,front])s.traverse(m=>{ for(const o of[].concat(m.material||[]))for(const u of Object.values(o.uniforms||{})){ const t=u.value; if(t?.isTexture&&!t.isRenderTargetTexture&&t.image)seen.add(t) } }); for(const t of seen){ R.initTexture(t); n+=(t.image.width||0)*(t.image.height||0); if(n>1e6){n=0;await nap()} } }
  load(80); crew.warm(R);
  { const c=[]; scene.traverse(o=>{if(o.isMesh&&o.frustumCulled){o.frustumCulled=false;c.push(o)}}); R.setRenderTarget(null);R.clear();sMesh.forEach(m=>m.visible=true);R.render(scene,cam);R.render(front,cam);sMesh.forEach(m=>m.visible=false); reflect(); c.forEach(o=>o.frustumCulled=true) }  // warm-up: uploads everything and lets buildings bake their own shadows before the mirror pass
  load(86);
  /* walk the whole page once out of sight, so nothing further down has to be sent to the graphics chip mid-scroll */
  { const keep=scr; for(const f of[.35,.7,1,1.25,1.6,2]){ scr=f<=1?mk.hero*f:mk.hero+(mk.end-mk.hero)*(f-1); journey(); if(st.p<1)hour.tick(0,st.p); draw(); load(86+f*4); await nap() } scr=keep; quality=KNOWN||1; resize(); journey(); hour.tick(0,st.p) }   // all of it was drawn very small: it is the sending that counts, and big pictures nobody sees would make the train ride stutter
  window.__pond={R,scene,cam,draw,reflect,koiScene,over,st,U,food,hour,crew,ship,station,board,unboard,rest,get bd(){return bd},get quality(){return quality},tuned:tr,PHONE}; window.__ride?.built?.(); requestAnimationFrame(t=>{last=t;tick(t)});
}
/* how far along the loading picture's number should be: see the first script in the page */
function load(n){ window.pondLoad?.(n) }
if(R) start().catch(e=>{console.error(e);still()});
