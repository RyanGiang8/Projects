// The hour of the day: from noon through golden dusk to a moonlit summer night. One number, U.night (0..1), drives it all:
// sky, sun, moon, stars, light on every painted surface, the lamps, one floating lantern, the page's own clouds and type,
// and the little strip at the side of the screen that sets it.
import {THREE,U,GLSL,LAMPS,uniforms,rng,clamp,lerp,smooth,merge} from '../kit.js';
import {NIGHT_U} from './distance.js';
const root=document.documentElement, col=c=>Array.isArray(c)?new THREE.Color().setRGB(...c):new THREE.Color(c);

/* ---------- the palette through the day ---------- */
const T=[0,.27,.50,.72,1];                     // noon, golden hour, sunset, blue hour, night
export const KEYS={                                   // null = whatever the day scene already uses, so noon is untouched
  a0:[null,'#3f88d2','#4a4fa4','#1a2f80','#081a56'], a1:[null,'#7fb9e2','#b06fae','#34529f','#0d3178'], a2:[null,'#ffe3b4','#ff9c86','#7c79bd','#125a98'], a3:[null,'#ffd694','#ffbd78','#d98fae','#1f8aa8'], a4:[null,'#ffc27c','#ffe08f','#f8b596','#63c0bd'],
  b0:[null,'#5b96d6','#4a56a6','#1a2c78','#0a184b'], b1:[null,'#97bfe0','#8a72bd','#2d4e9c','#102f6e'], b2:[null,'#dcdcd2','#e091ac','#6673b9','#184f8c'], b3:[null,'#ffe0ac','#ffb287','#c08bbb','#2a78a0'], b4:[null,'#ffca86','#ffd995','#f0aa9b','#58a6b4'],
  haze:[null,'#f3dfc2','#dd9fae','#6d83c0','#2d6694'],
  mist:[null,'#f6d9b4','#e3a1a4','#7f8fc8','#3d7ba6'],
  tSh:[[1,1,1],[.80,.72,.84],[.40,.33,.62],[.12,.17,.42],[.028,.085,.24]], tMid:[[1,1,1],[1.05,.86,.72],[.84,.52,.54],[.23,.31,.62],[.052,.155,.365]], tHi:[[1,1,1],[1.14,.90,.70],[1.22,.74,.54],[.44,.50,.84],[.128,.315,.625]], tLift:[[0,0,0],[.004,.002,.0],[.012,.004,.018],[.005,.010,.032],[.001,.009,.030]],
  cl0:['#a3bbe6','#a99fc8','#7f64a8','#3b478f','#1f3a7a'], cl1:['#bdd5f0','#d9b9bf','#c47ba6','#5f69b0','#33589e'], cl2:['#d9e9f7','#ffdcb4','#f7a58f','#9088c6','#6690cd'], cl3:['#fffdf3','#fff3d3','#ffe0a4','#e3b6cb','#c4dcf8'],
  ci:[null,'#fff0d6','#ffc0a0','#b79ad0','#6f9fd4'], sun:[[1,.8,.5],[1,.74,.36],[1.10,.52,.20],[.75,.26,.26],[.2,.1,.2]],
  cShal:[null,'#c9dcc0','#cfa3a8','#5a84b6','#1f7a94'], cMid:[null,'#7cb9c4','#8c7cb2','#2f69a6','#0f5278'], cDeep:[null,'#4e93b6','#565ca4','#1b478c','#08305c'], cPeb:[null,'#f3e6c6','#dcb0b4','#6f90bd','#3d83a0'], cPeb2:[null,'#8fb0ae','#8f84ab','#3f6a9c','#1d5672'], cLight:[null,'#fff3cf','#ffc9a4','#8fa6dc','#5fb0cc'],
  foam:[[1,1,1],[1.02,.92,.78],[1.02,.68,.58],[.44,.50,.80],[.17,.37,.60]], koi:[[1,1,1],[1,.94,.84],[.86,.68,.72],[.50,.56,.80],[.38,.54,.78]],
  over:[[1,1,1],[1,.95,.86],[.95,.76,.76],[.62,.66,.90],[.50,.64,.90]],
  glint:[[1,.9,.6],[1.1,.86,.46],[1.25,.74,.36],[.8,.55,.6],[.70,.88,1]] };
export const at=(t,f)=>{ let i=0; while(i<T.length-2&&t>T[i+1])i++; f(i,clamp((t-T[i])/(T[i+1]-T[i]))) };
const bump=(a,b,c,d,t)=>smooth(a,b,t)*(1-smooth(c,d,t));

/* ---------- the lantern on the pond ---------- */
function paperTex(){ const c=document.createElement('canvas'),W=c.width=512,H=c.height=320,g=c.getContext('2d'),r=rng(19); g.fillStyle='#fff6e2'; g.fillRect(0,0,W,H);
  for(let i=0;i<520;i++){ const x=r()*W,y=r()*H,l=r.range(8,40),a=r()*6.28; g.strokeStyle=r()<.5?'rgba(214,178,130,.16)':'rgba(255,255,250,.5)'; g.lineWidth=r.range(.5,1.4); g.beginPath(); g.moveTo(x,y); g.quadraticCurveTo(x+Math.cos(a)*l*.5+r.range(-6,6),y+Math.sin(a)*l*.5,x+Math.cos(a)*l,y+Math.sin(a)*l); g.stroke() }
  const flower=(x,y,s,a0,c0)=>{ for(let k=0;k<5;k++){ const a=a0+k*1.2566; g.save(); g.translate(x+Math.cos(a)*s*.62,y+Math.sin(a)*s*.62); g.rotate(a); g.fillStyle=c0; g.beginPath(); g.ellipse(0,0,s*.56,s*.42,0,0,7); g.fill(); g.restore() } g.fillStyle='#c8452e'; g.beginPath(); g.arc(x,y,s*.17,0,7); g.fill() };
  // face one: a plum branch in ink with a few vermilion flowers; face two: a maple leaf drifting over two brushed waves
  g.lineCap='round'; g.strokeStyle='#5b3b34'; const br=(w,...p)=>{g.lineWidth=w;g.beginPath();g.moveTo(p[0],p[1]);g.bezierCurveTo(...p.slice(2));g.stroke()};
  br(9,34,286,70,230,96,196,120,150); br(6,120,150,140,118,170,110,204,74); br(4,96,196,124,190,150,196,180,176); br(3,150,122,150,96,160,82,158,60);
  for(const[x,y,s]of[[204,74,17],[180,176,15],[126,148,19],[158,58,12],[92,214,13],[168,112,11]])flower(x,y,s,r()*3,r()<.5?'#e0664b':'#ea8a72');
  g.save(); g.translate(384,122); g.rotate(.35); g.fillStyle='#d8542f'; const half=[[0,-62],[13,-36],[30,-43],[25,-10],[47,-30],[50,-16],[66,-20],[56,3],[63,10],[30,30],[33,43],[5,38]]; g.beginPath(); [...half,...[...half].reverse().map(([a,b])=>[-a,b])].forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b)); g.closePath(); g.fill(); g.strokeStyle='#8f2f22'; g.lineWidth=3; g.beginPath(); g.moveTo(0,64); g.lineTo(0,-40); g.moveTo(0,20); g.lineTo(38,-12); g.moveTo(0,20); g.lineTo(-38,-12); g.stroke(); g.restore();
  g.strokeStyle='rgba(52,104,120,.75)'; for(const y of[246,268])for(let k=0;k<3;k++){ g.lineWidth=6-k*1.6; g.beginPath(); for(let x=276;x<=492;x+=6)g.lineTo(x,y+k*2+Math.sin(x*.052+y)*8); g.stroke() }
  const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; return t }
function floating(){ const L=[], tag=(g,k,s)=>{const n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++){a[i*3]=k;a[i*3+1]=s}g.setAttribute('color',new THREE.BufferAttribute(a,3));L.push(g)};
  const box=(x,y,z,w,h,d,k=0,s=.5,ry=0)=>{const g=new THREE.BoxGeometry(w,h,d);if(ry)g.rotateY(ry);g.translate(x,y,z);tag(g,k,s)};
  // raft: two runners and three boards
  for(const z of[-.22,.22])box(0,.0,z,.78,.07,.09,0,.25); for(const x of[-.235,0,.235])box(x,.055,0,.215,.045,.66,0,.55+x);
  const y0=.085,y1=.66,b0=.205,b1=.250; // four papers, a little wider at the top
  for(let f=0;f<4;f++){ const g=new THREE.PlaneGeometry(1,1,6,6),p=g.attributes.position,uv=g.attributes.uv; for(let i=0;i<p.count;i++){const u=p.getX(i),v=p.getY(i)+.5,b=lerp(b0,b1,v);p.setXYZ(i,u*2*b,lerp(y0,y1,v),b+.012*Math.sin((u+.5)*Math.PI)*Math.sin(v*Math.PI));uv.setXY(i,(u+.5)*.5+(f%2)*.5,v)} g.rotateY(f*Math.PI/2); g.computeVertexNormals(); tag(g,1,.5) }
  const post=(sx,sz)=>{const g=new THREE.BoxGeometry(.036,y1-y0+.07,.036),p=g.attributes.position;for(let i=0;i<p.count;i++){const v=clamp((p.getY(i)+(y1-y0)/2)/(y1-y0),0,1.06),b=lerp(b0,b1,v)+.006;p.setXYZ(i,p.getX(i)+sx*b,p.getY(i)+(y0+y1)/2+.02,p.getZ(i)+sz*b)}tag(g,0,.45)}; for(const a of[-1,1])for(const b of[-1,1])post(a,b);
  for(let f=0;f<4;f++){const a=f*Math.PI/2; for(const[y,b,h]of[[y0+.015,b0+.012,.034],[y1-.006,b1+.012,.034]]){const g=new THREE.BoxGeometry(b*2,h,.03);g.translate(0,y,b);g.rotateY(a);tag(g,0,.6)} const g=new THREE.BoxGeometry(b0*2+.03,.012,.014);g.translate(0,lerp(y0,y1,.34),lerp(b0,b1,.34)+.016);g.rotateY(a);tag(g,0,.35)}
  { const g=new THREE.PlaneGeometry(.47,.47);g.rotateX(-Math.PI/2);g.translate(0,y1-.10,0);tag(g,2,1) }   // the lit throat, seen from above
  const m=new THREE.Mesh(merge(L),new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexColors:true,uniforms:uniforms({map:{value:paperTex()},uOn:{value:0}}),
    vertexShader:`varying vec3 vK,vN,vW,vO; varying vec2 vU; void main(){vK=color;vU=uv;vO=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:GLSL+`uniform sampler2D map; uniform float uOn; varying vec3 vK,vN,vW,vO; varying vec2 vU;
      void main(){ vec3 n=normalize(vN); if(dot(n,cameraPosition-vW)<0.)n=-n; float l=dot(n,uSun)*.5+.5, fl=1.+.05*sin(uTime*3.1)*sin(uTime*4.7+1.)+.02*sin(uTime*9.), h=(vO.y-.085)/.575; vec3 c,e;
        if(vK.x<.5){ float g=vnoise(vec2(dot(vO.xz,vec2(1.,.7))*9.,vO.y*60.+vO.x*40.))-.5; float t=l+g*.18+(vK.y-.5)*.25; c=mix(vec3(.13,.075,.085),vec3(.36,.19,.115),smoothstep(.36,.46,t)); c=mix(c,vec3(.66,.40,.23),smoothstep(.66,.74,t)); c*=mix(.55,1.,smoothstep(-.06,.06,vW.y)); e=c*vec3(2.2,.95,.28)*(.25+.55*smoothstep(-.1,.3,h)); }
        else if(vK.x<1.5){ vec3 t=texture2D(map,vU).rgb; c=t*mix(vec3(.62,.66,.82),vec3(1.),smoothstep(.40,.60,l+(t.g-.8)*.1)); vec2 q=vec2(fract(vU.x*2.)-.5,h-.30); float hot=exp(-dot(q*vec2(1.5,1.25),q*vec2(1.5,1.25))*4.2);
          e=mix(vec3(.62,.15,.025),vec3(1.02,.46,.115),smoothstep(.05,.62,hot)); e=mix(e,vec3(1.28,.90,.40),smoothstep(.62,1.,hot)); e*=mix(vec3(.30,.10,.07),vec3(1.),smoothstep(.12,.80,t.g))*(.86+.14*t.b); }
        else { c=vec3(.55,.42,.30); e=vec3(1.7,1.15,.52); }
        vec3 o=relight(c,vW,n); gl_FragColor=vec4(aerial(mix(o,e*fl,uOn*(vK.x<.5?.62:1.))+(vK.x<.5?o*.38*uOn:vec3(0.)),distance(vW,cameraPosition)),1.);
        #include <colorspace_fragment>
      }`})); m.name='floating-lantern'; m.frustumCulled=false; return m }

/* ---------- soft halos round the lamps ---------- */
function halos(list){ const g=new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3)); g.setIndex([0,1,2,0,2,3]); const n=list.length,a=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4),b=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);
  list.forEach((h,i)=>{a.setXYZW(i,h.p.x,h.p.y,h.p.z,h.r);b.setXYZW(i,...h.c,0)}); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP',a); g.setAttribute('aC',b); g.instanceCount=n;
  const m=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:uniforms(),
    vertexShader:`attribute vec4 aP,aC; varying vec2 vU; varying vec4 vC; void main(){ vU=position.xy; vC=aC; if(aC.w<=.002){gl_Position=vec4(2.,2.,2.,1.);return;} vec3 d=normalize(cameraPosition-aP.xyz); vec4 v=viewMatrix*vec4(aP.xyz+d*min(aP.w*.35,1.2),1.); v.xy+=position.xy*aP.w; gl_Position=projectionMatrix*v; }`,
    fragmentShader:`varying vec2 vU; varying vec4 vC; void main(){ float r=length(vU); if(r>1.)discard; float k=1.-r; gl_FragColor=vec4(vC.rgb*(k*k*k*.55+exp(-r*9.)*.5)*vC.w,1.);
      #include <colorspace_fragment>
    }`})); m.frustumCulled=false; m.renderOrder=6; m.userData={a,b}; return m }

/* ---------- the page's own clouds: the same painting in dusk and moonlight, laid over the day one ---------- */
const CLOUD_LUT=[['#a98bc0','#e3a5b6','#fbcdb0','#ffe9cd','#fff6e8'],['#5870b4','#87a2d8','#b3c8ee','#cfddf6','#e1eafb']].map(p=>{ const s=[178,208,228,243,253],o=new Uint8ClampedArray(768),c=p.map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))); for(let v=0;v<256;v++){let k=0;while(k<3&&v>s[k+1])k++;const f=smooth(s[k],s[k+1],v);for(let j=0;j<3;j++)o[v*3+j]=lerp(c[k][j],c[k+1][j],f)} return o });
export function moonlight(cv){ if(!cv||cv.nextSibling)return; const w=cv.width,h=cv.height,src=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h),D=src.data; let after=cv;
  ['pd','pn'].forEach((name,q)=>{ const c=document.createElement('canvas'); c.width=w;c.height=h; const x=c.getContext('2d'),im=x.createImageData(w,h),o=new Uint32Array(im.data.buffer),L=CLOUD_LUT[q],P=new Uint32Array(256); for(let v=0;v<256;v++)P[v]=L[v*3]|L[v*3+1]<<8|L[v*3+2]<<16;
    for(let i=0,j=0;i<D.length;i+=4,j++){const a=D[i+3];if(a)o[j]=P[(D[i]*77+D[i+1]*150+D[i+2]*29)>>8]|a<<24} x.putImageData(im,0,0); c.className=name; c.style.cssText=cv.style.cssText+';position:absolute;'+(cv.style.position?'':'left:0;top:0;'); after.after(c); after=c }) }

/* ---------- everything together ---------- */
export function night(W){ const {scene,near,sky,wu,spots,small,calm,ripple,cam,splash,pool}=W, su=sky.material.uniforms, st={t:0,v:0,want:0,grab:false,applied:-1,busy:0,fold:false}, S=clamp;
  // bind each key to the colour it turns
  const bind=[]; const B=(k,target)=>{ const c=target.isColor?target:target.value; bind.push({c,k:KEYS[k].map(v=>v===null?c.clone():col(v))}) };
  for(const k of['a0','a1','a2','a3','a4','b0','b1','b2','b3','b4'])B(k,su[k]); B('ci',su.uCi); B('sun',su.uSunC); B('haze',U.haze); B('mist',NIGHT_U.mist);
  for(const k of['tSh','tMid','tHi','tLift','cl0','cl1','cl2','cl3'])B(k,U[k]); for(const k of['cShal','cMid','cDeep','cPeb','cPeb2','cLight'])B(k,wu[k]); B('foam',wu.uW); B('koi',wu.uKoiT); B('glint',wu.uPathC);
  const over=new THREE.Color(1,1,1), foamDay=['cW','cPale','cAqua','cTeal'].map(k=>[splash[k].value,splash[k].value.clone()]); bind.push({c:over,k:KEYS.over.map(col)});
  const moon=su.uMoonP.value, sun=su.uSunP.value; const slope={x:-.328,y:.31};

  /* lamps: [position, radius, colour, when it is lit, halo radius, halo strength] */
  const amber=[1.75,.78,.24], P=(o,x,y,z)=>o.localToWorld(new THREE.Vector3(x,y,z)), {hut,farm,stone,pagoda}=spots; for(const o of[hut,farm,stone,pagoda])o.updateMatrixWorld(true);
  const lampL=[ {p:P(hut,-1.5,1.45,3.25),r:3.3,i:1.25,t:.46}, {p:P(hut,1.55,1.45,3.25),r:3.3,i:1.25,t:.54}, {p:P(farm,0,1.35,2.5),r:2.6,i:1.0,t:.58}, {p:P(stone,0,1.04,0),r:1.35,i:.62,t:.41}, {p:new THREE.Vector3(),r:1.75,i:1.05,t:.36,float:1}, {p:P(pagoda,0,3.2,3.2),r:3.4,i:.42,t:.60}, {p:P(hut,-3.9,1.6,-.2),r:1.5,i:.6,t:.50} ];
  const H=[ {p:P(hut,-.1,1.45,2.2),r:4.2,c:[1,.46,.13],k:.24,t:.50}, {p:P(hut,-2.02,1.92,2.8),r:.95,c:[1,.55,.18],k:.55,t:.47}, {p:P(hut,2.04,1.90,2.8),r:.95,c:[1,.55,.18],k:.55,t:.55}, {p:P(farm,.2,1.5,2),r:2.8,c:[1,.46,.13],k:.26,t:.58}, {p:P(stone,0,1.04,0),r:1.25,c:[1,.55,.18],k:.55,t:.41}, {p:P(pagoda,0,4.2,2.4),r:4.6,c:[1,.42,.14],k:.16,t:.60}, {p:P(pagoda,0,9,1.8),r:3.4,c:[1,.42,.14],k:.12,t:.66}, {p:new THREE.Vector3(),r:1.9,c:[1,.50,.15],k:.36,t:.36,float:1} ];
  const hal=halos(H); near.add(hal);
  const lamp=floating(); near.add(lamp); const home=small?{x:1.7,z:1.5,s:1.6}:{x:3.8,z:3.0,s:1.10}; lamp.scale.setScalar(home.s); let nextRing=2;

  /* where the moon stands: over the cherry tree on wide screens, between the two peaks on tall ones */
  function resize(){ const cv=document.getElementById('scene'),w=cv.clientWidth||innerWidth,h=cv.clientHeight||innerHeight,f=h/2/Math.tan(cam.fov*Math.PI/360); su.uPx.value=1/f; if(w<700){slope.x=.15;slope.y=.43} else {slope.x=-.328;slope.y=.31} st.applied=-1 }
  const dir=(o,x,y)=>{const l=1/Math.hypot(x,y,1);o.x=x*l;o.y=y*l;o.z=-l};

  function apply(t,p){ U.night.value=t; at(t,(i,f)=>{for(const b of bind)b.c.copy(b.k[i]).lerp(b.k[i+1],f)}); su.uDayL.value=1-smooth(.0,.4,t); su.uStar.value=smooth(.56,.96,t); U.clW.value=smooth(0,.16,t);
    for(const[c,d]of foamDay){c.copy(d);c.r*=wu.uW.value.r*1.15;c.g*=wu.uW.value.g*1.15;c.b*=wu.uW.value.b*1.12} for(const m of pool)m.material.color.copy(over);
    root.style.setProperty('--n',t.toFixed(3)); root.style.setProperty('--pd',smooth(.06,.44,t).toFixed(3)); root.style.setProperty('--pn',smooth(.52,.86,t).toFixed(3)); root.classList.toggle('dark',t>.57); hourUI(t); window.__pondNight=t; if(calm)dispatchEvent(new Event('pondhour')) }
  function place(t,p){ // the sun goes down between the peaks, then the moon comes up; both drift a little as you travel
    const g=clamp((t-.10)/.62); dir(sun,lerp(-.40,small?-.04:.44,g),lerp(.56,small?.19:0.,g)); sun.w=bump(.10,.30,.58,.74,t);
    const u=smooth(.58,.94,t),j=smooth(.45,1.25,p); dir(moon,lerp(slope.x,small?.17:-.60,j)+(1-u)*.06,lerp(slope.y,small?.46:.40,j)*lerp(.25,1,u)); moon.w=smooth(.56,.84,t);
    const k=U.key.value, a=sun.w*.8, b=moon.w; if(a>b){k.set(sun.x,sun.y+.12,sun.z,(a-b)*.8)}else k.set(moon.x,moon.y+.10,moon.z,(b-a)*.85); const s1=sun.w*(1-smooth(.50,.60,t))*smooth(.2,.4,t)*.8,m1=b*smooth(.55,1,u); wu.uMoonP.value.copy(m1>s1?moon:sun); wu.uPath.value=Math.max(s1,m1)*(1-smooth(.75,.98,p)) }
  function lights(t,time){ const A=hal.userData.a,Bq=hal.userData.b,on=(l,i)=>smooth(l.t,l.t+.07,t)*(1+.05*Math.sin(time*(2.1+i*.37)+i*9)*Math.sin(time*(3.3+i*.2)));
    lampL.forEach((l,i)=>{const k=on(l,i)*l.i;U.lamp.value[i].set(l.p.x,l.p.y,l.p.z,1/(l.r*l.r));U.lampC.value[i].set(amber[0]*k,amber[1]*k,amber[2]*k)}); H.forEach((h,i)=>{A.setXYZW(i,h.p.x,h.p.y,h.p.z,h.r);Bq.setW(i,on(h,i)*h.k)}); A.needsUpdate=Bq.needsUpdate=true }
  function drift(time){ const x=home.x+Math.sin(time*.061)*.42+Math.sin(time*.023+1)*.22,z=home.z+Math.cos(time*.047)*.34,y=Math.sin(time*.9)*.014+Math.sin(time*.53+2)*.008; lamp.position.set(x,y+.012,z); lamp.rotation.set(Math.sin(time*.71)*.028,.52+Math.sin(time*.043)*.35,Math.sin(time*.83+1)*.032);
    for(const l of[lampL[4],H[7]])l.p.set(x,y+.36*home.s,z); if(time>nextRing){nextRing=time+3.6+Math.sin(time)*.8;ripple(x,z,.17)} }

  /* ---------- the strip of sky at the side ---------- */
  const box=document.getElementById('hour'),inp=box&&box.querySelector('input'),orb=box&&box.querySelector('.orb'); const WORD=t=>t<.14?'Day':t<.38?'Golden hour':t<.60?'Sunset':t<.84?'Twilight':'Night';
  function hourUI(t){ if(!box)return; box.style.setProperty('--at',t.toFixed(4)); box.style.setProperty('--bow',(4*t*(1-t)).toFixed(4)) }
  function say(){ const w=WORD(st.want); if(inp.getAttribute('aria-valuetext')!==w)inp.setAttribute('aria-valuetext',w) }
  const keep=()=>{try{localStorage.setItem('pond-hour',st.want.toFixed(2))}catch(e){}};
  let saved=.51; /* it opens at sunset until someone picks another hour */ try{const v=parseFloat(localStorage.getItem('pond-hour'));if(!isNaN(v))saved=S(v)}catch(e){} st.t=st.want=saved;
  if(inp){ let down=false,moved=0,x0=0,y0=0,touch=false,off=false,from=0; inp.value=Math.round(saved*100); say(); box.querySelector('.open').addEventListener('click',()=>{st.busy=performance.now()+4500});   // on phones the strip folds to its sun or moon while you read
    inp.addEventListener('input',()=>{ if(touch&&down&&moved<=5)return; let v=inp.value/100; if(v<.05)v=0; if(v>.95)v=1; if(down&&moved>5)st.grab=true; st.want=v; st.busy=performance.now()+3500; say() });
    inp.addEventListener('change',()=>{ st.grab=false; if(off){off=false;inp.value=Math.round(from*100);return} if(touch){const v=inp.value/100;st.want=v<.05?0:v>.95?1:v;say()} if(small)inp.blur(); inp.value=Math.round(st.want*100); keep() });
    inp.addEventListener('pointerdown',e=>{down=true;off=false;touch=e.pointerType==='touch';from=st.want;moved=0;x0=e.clientX;y0=e.clientY}); addEventListener('pointermove',e=>{if(down)moved=Math.max(moved,touch?Math.abs(e.clientX-x0):Math.hypot(e.clientX-x0,e.clientY-y0))},{passive:true}); addEventListener('pointerup',()=>{down=false;st.grab=false}); addEventListener('pointercancel',()=>{ if(!down)return; down=false; st.grab=false; if(moved<=5||!touch||st.want===from){off=true;st.want=from;inp.value=Math.round(from*100);say()} });   // a swipe that turned into scrolling leaves the hour alone
    inp.addEventListener('keydown',e=>{ const s={ArrowRight:.05,ArrowDown:.05,ArrowLeft:-.05,ArrowUp:-.05,PageDown:.25,PageUp:-.25}[e.key]; if(s==null&&e.key!=='Home'&&e.key!=='End')return; e.preventDefault(); st.want=e.key==='Home'?0:e.key==='End'?1:S(Math.round((st.want+s)*100)/100); inp.value=Math.round(st.want*100); say(); keep() }) }

  function tick(dt,p){ const time=U.time.value, d=st.want-st.t; if(calm){st.t=st.want;st.v=0} else if(Math.abs(d)>.0003||Math.abs(st.v)>.0003){ const w=st.grab?15:3.1; st.v+=(d*w*w-2*w*st.v)*dt; if(!st.grab)st.v=clamp(st.v,-.36,.36); st.t=S(st.t+st.v*dt) } else st.t=st.want;
    if(box&&small){const fold=p>.9&&!st.grab&&performance.now()>st.busy&&document.activeElement!==inp; if(fold!==st.fold){st.fold=fold;box.classList.toggle('mini',fold)}}
    if(st.t!==st.applied){apply(st.t,p);st.applied=st.t} place(st.t,p); if(p<1){drift(time);lights(st.t,time);lamp.material.uniforms.uOn.value=smooth(.34,.43,st.t)} }
  return {tick,resize,st} }
