/* The photography gallery: a white hall you walk through. Its shape is in ./form.js, the daylight on it is worked out by ./bake.js, and ./hall.js puts it together.
   This file is the visitor: where you stand, where you look, what a scroll, a swipe or a click does, and which photographs are loaded. */
import { THREE, U, clamp, lerp, smooth } from '../kit.js';
import { createHall, createOutside, EYE, HALF, BAY, MOD, DOOR, PLAT, SX } from './hall.js'; import { createStop, CAR, IN, WALK, stepIn } from './stop.js';
const root=document.documentElement, $=q=>document.querySelector(q), cv=$('#scene'), Q=new URLSearchParams(location.search), PI=Math.PI, nap=()=>new Promise(r=>setTimeout(r));
const calm=matchMedia('(prefers-reduced-motion: reduce)').matches, CATS=window.GALLERY||[];
let W=innerWidth,H=innerHeight,small=W<700; const q=small?.5:1, ride=window.__ride;
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2, soft=t=>t*t*(3-2*t), near0=a=>Math.atan2(Math.sin(a),Math.cos(a));

let R; if(!root.classList.contains('as-list'))try{ R=new THREE.WebGLRenderer({canvas:cv,antialias:true,stencil:false,powerPreference:'high-performance'}) }catch(e){ root.classList.add('as-list');ride?.leave(true) }
async function start(){
  const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(50,1,.12,2400), step=n=>ride?.progress(n); step(10); if(ride){ if(ride.arriving)await ride.seated(); await ride.fonts() }
  const hall=await createHall({cats:CATS,q,small,nap}); step(50); const {L,wings}=hall; scene.add(hall.o);
  const out=await createOutside({hall,q,nap,R}); scene.add(out.o); const stop=createStop({q,PLAT}); scene.add(stop.o); step(76); scene.updateMatrixWorld(true);

  /* ---------- the mirror in the floor ---------- */
  const mir=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}), fu=hall.fm.uniforms; fu.tR.value=mir.texture; const vcam=new THREE.PerspectiveCamera(), plane=new THREE.Plane(), cp=new THREE.Vector4(), qv=new THREE.Vector4(), look=new THREE.Vector3(), UP=new THREE.Vector3(0,1,0);
  function reflect(){ const p=cam.position; look.set(0,0,-1).applyQuaternion(cam.quaternion).add(p); vcam.position.set(p.x,-p.y,p.z); vcam.up.set(0,1,0).applyQuaternion(cam.quaternion); vcam.up.y*=-1; vcam.lookAt(look.x,-look.y,look.z); vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(cam.projectionMatrix); fu.mR.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    plane.setFromNormalAndCoplanarPoint(UP,look.set(0,-.01,0)).applyMatrix4(vcam.matrixWorldInverse); cp.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant); const m=vcam.projectionMatrix,e=m.elements; qv.set((Math.sign(cp.x)+e[8])/e[0],(Math.sign(cp.y)+e[9])/e[5],-1,(1+e[10])/e[14]); cp.multiplyScalar(2/cp.dot(qv)); e[2]=cp.x;e[6]=cp.y;e[10]=cp.z+1;e[14]=cp.w; vcam.projectionMatrixInverse.copy(m).invert();
    hall.floor.visible=false; const bv=hall.beams.visible; hall.beams.visible=false; const yv=out.yard.visible, sc=stop.scenery, sv=sc&&sc.visible; if(small){out.yard.visible=false;if(sc)sc.visible=false} R.setRenderTarget(mir);R.clear();R.render(scene,vcam);R.setRenderTarget(null); hall.floor.visible=true; hall.beams.visible=bv; out.yard.visible=yv; if(sc)sc.visible=sv }

  /* ---------- where you can stand ---------- */
  const START=small?9.8:3.7, HMAX=L-5.4+START, GAZE=small?1.02:.70, OFF=.80, TURN=4.6, last=w=>w.L-3.1, span=w=>2*last(w)+TURN; const P=(x=0,y=EYE,z=0,yaw=0,pitch=0)=>({x,y,z,yaw,pitch});
  const inHall=h=>P(0,EYE,START-h,0,.045*(1-smooth(HMAX-9,HMAX,h))+.075*smooth(HMAX-9,HMAX,h));
  /* a side hall is a loop: in along the left wall, round by the garden window, and back along the other wall, so every picture has its turn in front of you */
  function inWing(w,s){ const D=last(w), S=span(w); let d,x,y; if(s<D){ d=s;x=OFF*smooth(0,3,s);y=GAZE*smooth(.2,3.4,s) } else if(s<D+TURN){ const u=(s-D)/TURN,k=soft(u); d=D+.7*Math.sin(PI*u);x=OFF*Math.cos(PI*k);y=GAZE-PI*k } else { d=S-s;x=-OFF*smooth(0,3,S-s);y=-PI+GAZE*smooth(.2,3.0,S-s) }
    const c=w.side, X=c*(SX+d+.2), Z=w.z+c*x; return P(X,EYE,Z,y-c*PI/2,0) }
  const facing=e=>{ const w=e.wing, D=last(w), a=(HALF+OFF)/Math.tan(GAZE); return e.side<0?clamp(e.d-a,1.2,D):clamp(span(w)-e.d-a,D+TURN*.8,span(w)-1.2) };
  const n3=new THREE.Vector3(), room=()=>({w:small?W-20:W*.86,h:small?H-250:H-176,cy:small?H*.5-28:H*.5-4});   // the part of the screen a picture may fill
  function facePhoto(e){ const r=room(), t=Math.tan(cam.fov*PI/360), dist=Math.max(e.h*H/(r.h*2*t),e.w*H/(r.w*2*t)); e.m.getWorldPosition(n3).sub(hall.o.position); const c=e.wing.side, ry=e.m.parent.rotation.y+e.wing.o.rotation.y; return {...P(n3.x+Math.sin(ry)*dist,n3.y+(r.cy-H/2)/H*2*t*dist,n3.z+Math.cos(ry)*dist,ry,0),dist} }

  const st={mode:'hall',h:0,th:0,w:null,s:0,ts:0,e:null,move:null,lx:0,ly:0,tlx:0,tly:0,mx:0,my:0,drag:0,over:0}; let now=inHall(0);
  /* going from one place to another. via: a point to pass through on the way */
  const go=(to,T,o={})=>new Promise(done=>{ st.move?.done(); const a={...now}, dy=near0(to.yaw-a.yaw); st.move={a,to,dy,T:calm?.001:T,t:0,done,...o} });
  let busy=0; const tag=()=>++busy;
  const doors=$('#shut'), shut=async f=>{ if(calm){await f();return} doors.classList.add('on'); await new Promise(r=>setTimeout(r,470)); await f(); await new Promise(r=>setTimeout(r,140)); doors.classList.remove('on') };

  async function toWing(w,o={}){ if(st.mode==='wing'&&st.w===w&&!st.e){return} const id=tag(); hideCrisp(); st.e=null; const h=clamp(START-w.z+2.2-1.2,0,HMAX), far=st.mode!=='hall'||Math.abs(st.h-h)>17||o.cut; want(w); mark('wing',w,o);
    const arrive=()=>{ st.mode='wing';st.w=w;st.s=st.ts=o.s||0;st.th=st.h=h;hud() };
    if(far){ await shut(()=>{ if(id!==busy)return; st.move=null; arrive(); now=inWing(w,st.s); return ready(w) }); return }
    st.mode='go'; hud(); const to=inWing(w,0), d=Math.hypot(now.x,now.z-w.z); await go(to,clamp(1.5+d*.10,1.9,3.3),{via:P(0,EYE,w.z+Math.sign(now.z-w.z||1)*.6),turn:[.30,.92]}); if(id!==busy)return; arrive() }
  async function toHall(o={}){ const id=tag(), w=st.w; hideCrisp(); st.e=null; mark('hall',null,o); if(!w){st.mode='hall';hud();return} const h=clamp(START-w.z-1.2+(o.back?-1.5:1.0),0,HMAX), s=st.s, deep=Math.min(s,span(w)-s); const land=()=>{ st.mode='hall';st.w=null;st.h=st.th=h;hud() };
    if(deep>7){ await shut(()=>{ if(id!==busy)return; st.move=null;land();now=inHall(h) }); return }
    st.mode='go'; hud(); await go(inHall(h),2.1,{via:P(w.side*1.2,EYE,w.z),turn:[.15,.95]}); if(id!==busy)return; land() }
  async function toPhoto(e,o={}){ const id=tag(), w=e.wing, was=st.e; hideCrisp(); want(w,e); if(st.w!==w){ await toWing(w,{s:facing(e),cut:true}); if(busy!==id+1)return; return toPhoto(e,o) } st.e=e; st.mode='photo'; hud(); const d=Math.hypot(now.x-facePhoto(e).x,now.z-facePhoto(e).z); await go(facePhoto(e),was?clamp(.45+d*.09,.55,1.1):clamp(.6+d*.10,.8,1.3)); if(id!==busy)return; st.s=st.ts=facing(e); showCrisp(e) }
  async function leavePhoto(){ if(!st.e)return; const id=tag(), e=st.e; hideCrisp(); st.e=null; st.mode='go'; st.s=st.ts=facing(e); hud(); await go(inWing(e.wing,st.s),.8); if(id!==busy)return; st.mode='wing'; hud() }
  const beside=(e,k)=>{ const n=e.wing.pics.length; return e.wing.pics[(e.i+k+n)%n] };

  /* ---------- the photograph itself, at full sharpness, laid exactly over the one on the wall ---------- */
  const crisp=$('#crisp'); let cur=null; const place=()=>{ if(!cur)return; const p=facePhoto(cur), t=Math.tan(cam.fov*PI/360), k=H/(2*t*(p.dist-.0)), w=cur.w*k, h=cur.h*k, r=room(); crisp.style.cssText=`left:${(W-w)/2}px;top:${r.cy-h/2}px;width:${w}px;height:${h}px` };
  function showCrisp(e){ cur=e; place(); crisp.alt=e.p.alt; const src=e.p.full; crisp.onload=()=>{ if(cur===e)crisp.decode?.().catch(()=>{}).then(()=>{if(cur===e)crisp.classList.add('on')}) }; crisp.src=src; for(const k of[1,-1]){const i=new Image();i.src=beside(e,k).p.full} }
  function hideCrisp(){ cur=null; crisp.onload=null; crisp.classList.remove('on') }

  /* ---------- loading pictures: the ones near you first, and only as many as the device can hold ---------- */
  const KEEP=small?22:60, all=[...hall.pics,...wings.map(w=>({...w.cover,i:-1,wing:w,isCover:true}))], queue=[]; let loading=0; for(const e of all){e.t=null;e.state=0;e.in=0}
  const load=e=>{ e.state=1;loading++; const im=new Image(); im.decoding='async'; im.onload=async()=>{ try{await im.decode()}catch(_){} queue.push([e,im]) }; im.onerror=()=>{loading--;e.state=3}; im.src=small&&e.p.low||e.p.src };
  const far=e=>{ if(e.isCover)return st.mode==='hall'||st.mode==='go'?Math.abs(now.z-(e.wing.z-BAY))*.5:200; if(st.e&&st.e.wing===e.wing)return Math.abs(e.i-st.e.i)*2; if(st.w===e.wing||aim===e.wing){ const s=facing(e)-(st.w===e.wing?st.s:0); return s<-3?8-s*1.5:Math.abs(s) } return st.w?300+e.i:40+Math.abs(now.z-e.wing.z)*2+Math.min(e.d,60)*3 }; let aim=null; const want=(w,e)=>{aim=w};
  let tick10=0; function photos(dt){ if(queue.length){ const[e,im]=queue.shift(); loading--; const t=e.t=new THREE.Texture(im); t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=small?4:8;t.needsUpdate=true; if(e.isCover){const a=im.width/im.height,b=e.w/e.h;if(a>b)e.m.material.uniforms.uV.value.set(b/a,1,(1-b/a)/2,0);else e.m.material.uniforms.uV.value.set(1,a/b,0,(1-a/b)/2)} R.initTexture(t); e.m.material.uniforms.map.value=t; e.state=2 }
    for(const e of hall.pics){ const u=e.m.material.uniforms.uDim, to=st.mode==='photo'&&st.e!==e?.42:1; if(Math.abs(u.value-to)>.002)u.value+=(to-u.value)*(1-Math.exp(-dt*5)) }
    for(const e of all)if(e.state===2&&e.in<1){ e.in=calm?1:Math.min(1,e.in+dt/1.15); e.m.material.uniforms.uIn.value=soft(e.in) }
    if((tick10=(tick10+1)%8)===0){ const a=all.map(e=>[far(e),e]).sort((x,y)=>x[0]-y[0]); a.forEach(([d,e],i)=>{ if(i<KEEP){ if(e.state===0&&loading<4&&(d<70||loading===0))load(e) } else if(e.state===2&&d>60){ e.t.dispose();e.t=null;e.state=0;e.in=0;e.m.material.uniforms.map.value=null;e.m.material.uniforms.uIn.value=0 } }) } }
  const ready=w=>new Promise(r=>{ const t0=performance.now(), c=()=>{ const first=all.filter(e=>!e.isCover&&e.wing===w).sort((a,b)=>far(a)-far(b)).slice(0,3); first.every(e=>e.state>=2)||performance.now()-t0>900?r():setTimeout(c,40) }; c() });

  /* ---------- the words around the picture ---------- */
  const place_=$('#place'), nameEl=$('#placeName'), countEl=$('#placeCount'), live=$('#live'); let said='';
  function hud(){ root.dataset.mode=st.mode==='go'?(st.w?'wing':'hall'):st.mode; for(const b of document.querySelectorAll('#halls a'))b.toggleAttribute('aria-current',!!st.w&&b.dataset.id===st.w.id); if(st.w)nameEl.textContent=st.w.name; count(); const s=st.e?`${st.w.name}, photo ${st.e.i+1} of ${st.w.pics.length}`:st.w?`${st.w.name} hall`:'Main hall'; if(s!==said)live.textContent=said=s }
  let shown=''; function count(){ if(!st.w)return; const n=st.w.pics.length; let i=0; if(st.e)i=st.e.i; else { let b=1e9; for(const e of st.w.pics){const d=Math.abs(facing(e)-st.s);if(d<b){b=d;i=e.i}} } const t=`${i+1} / ${n}`; if(t!==shown)countEl.textContent=shown=t }
  /* the address keeps up, so Back works and a side hall can be linked to */
  function mark(k,w,o){ if(o.quiet)return; const u=location.pathname+location.search+(w?'#'+w.id:''); if(u!==location.pathname+location.search+location.hash)history.pushState(null,'',u) }
  const fromHash=(o={})=>{ const w=wings.find(w=>'#'+w.id===location.hash); w?toWing(w,{quiet:true,...o}):st.w&&toHall({quiet:true}) }; addEventListener('popstate',()=>fromHash());

  /* ---------- your hands ---------- */
  const moved=()=>root.classList.add('walked'); let locked=true;
  function walk(m){ if(locked)return; if(st.mode==='hall'){ st.th=clamp(st.th+m,0,HMAX); moved() } else if(st.mode==='wing'){ const S=span(st.w), t=st.ts+m; st.over=t<0||t>S?st.over+Math.abs(m):0; st.ts=clamp(t,0,S); moved(); if(st.over>1.3&&Math.min(st.s,S-st.s)<1.2){st.over=0;toHall({back:t<0})} } }
  let acc=0,cool=0; addEventListener('wheel',e=>{ if(root.classList.contains('as-list')||e.ctrlKey)return; e.preventDefault(); const d=clamp((Math.abs(e.deltaX)>Math.abs(e.deltaY)&&st.mode==='photo'?e.deltaX:e.deltaY)*(e.deltaMode===1?18:e.deltaMode===2?H:1),-260,260); if(st.mode==='photo'){ if(performance.now()<cool)return; acc+=d; if(Math.abs(acc)>70){const k=Math.sign(acc);acc=0;cool=performance.now()+620;toPhoto(beside(st.e,k))} return } walk(d*.0125) },{passive:false});
  const ray=new THREE.Raycaster(), pt=new THREE.Vector2(); const pick=(x,y)=>{ pt.set(x/W*2-1,1-y/H*2); ray.setFromCamera(pt,cam); ray.far=34; for(const i of ray.intersectObjects(hall.hits,false)){ const h=i.object.userData.hit; if(h.kind==='photo'&&st.w!==h.wing)return {kind:'door',wing:h.wing}; if(i.object.material.side===THREE.DoubleSide||i.face.normal.z>0&&ray.ray.direction.dot(look.set(0,0,1).transformDirection(i.object.matrixWorld))<0)return h } return null };
  const act=h=>{ if(!h||locked)return; moved(); if(h.kind==='photo')toPhoto(h.m?h:h); else if(st.w===h.wing)toHall(); else toWing(h.wing) };
  let pd=null,vel=0; cv.addEventListener('pointerdown',e=>{ if(!e.isPrimary)return; cv.setPointerCapture(e.pointerId); pd={x:e.clientX,y:e.clientY,px:e.clientX,py:e.clientY,t:performance.now(),far:0,ax:null,touch:e.pointerType!=='mouse'}; vel=0 });
  cv.addEventListener('pointermove',e=>{ st.mx=e.clientX/W*2-1;st.my=e.clientY/H*2-1; if(!pd){ hover(e.clientX,e.clientY);return } const dx=e.clientX-pd.px,dy=e.clientY-pd.py; pd.px=e.clientX;pd.py=e.clientY;pd.far=Math.max(pd.far,Math.hypot(e.clientX-pd.x,e.clientY-pd.y)); if(pd.far<8)return; if(!pd.ax)pd.ax=Math.abs(e.clientX-pd.x)>Math.abs(e.clientY-pd.y)*1.15?'x':'y';
    if(st.mode==='photo')return; if(pd.ax==='x')st.tlx=clamp(st.tlx+dx/W*(small?1.5:2.2),-1.1,1.1); else { const m=-dy/H*(small?11:12); walk(m); const t=performance.now(); vel=lerp(vel,m/Math.max(.008,(t-(pd.lt||t-16))/1000),.35); pd.lt=t } });
  const up=e=>{ if(!pd)return; const p=pd; pd=null; if(p.far<9&&performance.now()-p.t<600){ act(st.mode==='photo'?'out':pick(e.clientX,e.clientY)); if(st.mode==='photo'&&!st.move)leavePhoto(); return } const dx=e.clientX-p.x,dy=e.clientY-p.y; if(st.mode==='photo'){ if(p.ax==='x'&&Math.abs(dx)>40)toPhoto(beside(st.e,dx<0?1:-1)); else if(p.ax==='y'&&Math.abs(dy)>60)leavePhoto() } else if(p.ax==='y'){ walk(clamp(vel,-14,14)*.42); if(small&&st.mode==='wing')settle(Math.sign(vel)) } };
  /* on a phone a swipe comes to rest in front of a picture, not between two */
  function settle(way){ let b=null,m=2.6; for(const e of st.w.pics){ const g=facing(e)-st.ts, d=Math.abs(g)*(g*way<0?1.6:1); if(d<m){m=d;b=e} } if(b)st.ts=facing(b) } cv.addEventListener('pointerup',up); cv.addEventListener('pointercancel',()=>{pd=null});
  let hot=null; function hover(x,y){ const h=locked||st.mode==='photo'||st.mode==='go'?null:pick(x,y); if(h===hot)return; hot=h; cv.style.cursor=st.mode==='photo'?'zoom-out':h?'pointer':'' }
  // the picture lies above the scene, so it passes touches on
  crisp.addEventListener('click',()=>leavePhoto()); { let a=null; crisp.addEventListener('touchstart',e=>{a=e.touches.length===1?[e.touches[0].clientX,e.touches[0].clientY]:null},{passive:true}); crisp.addEventListener('touchend',e=>{ if(!a)return; const dx=e.changedTouches[0].clientX-a[0],dy=e.changedTouches[0].clientY-a[1];a=null; if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)){e.cancelable&&e.preventDefault();toPhoto(beside(st.e,dx<0?1:-1))}else if(Math.abs(dy)>60){e.cancelable&&e.preventDefault();leavePhoto()} }) }
  addEventListener('keydown',e=>{ if(e.metaKey||e.ctrlKey||e.altKey||root.classList.contains('as-list')||e.target.matches?.('input'))return; const k=e.key; if(st.mode==='photo'){ if(k==='ArrowRight'||k==='ArrowDown'||k===' ')toPhoto(beside(st.e,1));else if(k==='ArrowLeft'||k==='ArrowUp')toPhoto(beside(st.e,-1));else if(k==='Escape')leavePhoto();else return; e.preventDefault();return }
    if(k==='ArrowUp'||k==='w'||k==='PageDown'||k===' '&&!e.target.matches?.('a,button'))walk(k.length>2&&k[0]==='P'?6:1.5);else if(k==='ArrowDown'||k==='s'||k==='PageUp')walk(k[0]==='P'?-6:-1.5);
    else if(k==='ArrowLeft'||k==='ArrowRight'){ const s=k==='ArrowLeft'?-1:1; if(st.mode==='hall'){ const c=wings.filter(w=>w.side===s).sort((a,b)=>Math.abs(now.z-2.5-a.z)-Math.abs(now.z-2.5-b.z))[0]; c&&act({kind:'door',wing:c}) } else if(st.mode==='wing'){ let b=null,m=1e9; for(const p of st.w.pics){const d=Math.abs(facing(p)-st.s);if(d<m){m=d;b=p}} toPhoto(b) } }
    else if(k==='Escape'&&st.w)toHall();else return; e.preventDefault() });
  for(const a of document.querySelectorAll('#halls a'))a.addEventListener('click',e=>{ if(e.metaKey||e.ctrlKey||e.shiftKey)return; e.preventDefault(); const w=wings.find(w=>w.id===a.dataset.id); w&&act({kind:'door',wing:w}) });
  $('#back').addEventListener('click',()=>st.e?leavePhoto():toHall()); $('#prev').addEventListener('click',()=>st.e&&toPhoto(beside(st.e,-1))); $('#next').addEventListener('click',()=>st.e&&toPhoto(beside(st.e,1)));

  /* ---------- every picture of the film ---------- */
  let quality=1; function resize(){ W=innerWidth;H=innerHeight; small=W<700; const d=Math.min(devicePixelRatio||1,small?1.75:1.5,Math.max(1,Math.sqrt(2.6e6/(W*H))))*quality; R.setPixelRatio(d);R.setSize(W,H,false);mir.setSize(Math.max(2,W*d>>1),Math.max(2,H*d>>1)); cam.aspect=W/H; cam.fov=lerp(68,52,clamp((cam.aspect-.45)/1.1)); cam.updateProjectionMatrix(); out.sky.material.uniforms.uPx.value=2*Math.tan(cam.fov*PI/360)/H; if(st.e){now=facePhoto(st.e);place()} n=0 }
  const A=new THREE.Vector3(),Bz=(a,b,c,t)=>(1-t)*(1-t)*a+2*(1-t)*t*b+t*t*c; let n=0,last_=0,avg=.016,fr=0,arriving=null;
  function pose(dt){ if(arriving){now=arriving(dt)||now} else if(st.move){ const m=st.move; m.t=Math.min(1,m.t+dt/m.T); const k=m.via?soft(m.t):ease(m.t), y=m.turn?soft(clamp((m.t-m.turn[0])/(m.turn[1]-m.turn[0]))):k, v=m.via; now={x:v?Bz(m.a.x,v.x,m.to.x,k):lerp(m.a.x,m.to.x,k),y:lerp(m.a.y,m.to.y,k),z:v?Bz(m.a.z,v.z,m.to.z,k):lerp(m.a.z,m.to.z,k),yaw:m.a.yaw+m.dy*y,pitch:lerp(m.a.pitch,m.to.pitch,k)}; if(m.t>=1){now={...m.to};st.move=null;m.done()} }
    else if(st.mode==='hall'){ st.h+=(st.th-st.h)*(calm?1:1-Math.exp(-dt*4.2)); now=inHall(st.h) } else if(st.mode==='wing'){ st.s+=(st.ts-st.s)*(calm?1:1-Math.exp(-dt*4.2)); now=inWing(st.w,st.s); count() } else if(st.e)now=facePhoto(st.e);
    const free=st.mode==='photo'||arriving?0:1; if(!pd)st.tlx*=Math.exp(-dt*1.1); const k=1-Math.exp(-dt*5); st.lx+=((-st.tlx*-1+(small?0:-st.mx*.10))*free-st.lx)*k; st.ly+=((small?0:-st.my*.045)*free-st.ly)*k;
    cam.position.set(Math.abs(now.x)<SX-.3&&st.mode!=='photo'&&!arriving?hall.swerve(now.x,now.z):now.x,now.y,now.z); cam.rotation.set(now.pitch+st.ly,now.yaw+st.lx,0,'YXZ'); cam.updateMatrixWorld() }
  /* only what can be seen is drawn: a side hall shows through its doorway, and from inside one the great hall is behind you */
  let homing=false; function visible(){ for(const w of wings){ const here=st.w===w||aim===w&&st.mode!=='hall', hz=now.z-w.z; w.o.visible=w.floor.visible=st.w?st.w===w||(w.z===st.w.z&&Math.abs(now.x)<SX+5):(hz>(homing?-34:-2.6)&&hz<30)||here; if(w.low)w.low.visible=here||Math.abs(hz)<HALF+1.5 } const deep=st.w&&Math.abs(now.x)>SX-.5; out.stand(deep?st.w:null); out.far.visible=out.yard.visible=!deep; hall.beams.visible=!st.w||Math.abs(now.x)<SX; if(!deep)for(const o of out.yard.children)if(!o.isMesh){ const d=now.z-o.position.z; o.visible=d>-4&&d<(small?24:44) } }
  R.autoClear=false; R.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id); R.info.autoReset=false; R.debug.checkShaderErrors=Q.has('check');
  function draw(){ R.info.reset(); if(n++%2===0)reflect(); R.clear();R.render(scene,cam) }
  function frame(t){ const dt=Math.min(.05,(t-last_)/1000||.016); last_=t; if(!calm)U.time.value+=dt; pose(dt);visible();photos(dt);draw(); if(root.classList.contains('as-list')||resting){running=false;return}
    if(++fr>90&&document.visibilityState==='visible'){ avg+=(dt-avg)*.03; if(fr>240&&avg>.0215&&quality>.56){quality*=.86;fr=0;avg=.016;resize()} } requestAnimationFrame(frame) }
  let running=false; const run=()=>{ if(running)return; running=true;last_=performance.now();requestAnimationFrame(frame) };
  resize(); addEventListener('resize',resize); pose(0); visible(); step(82);
  try{ await Promise.race([R.compileAsync(scene,cam),new Promise(r=>setTimeout(r,8000))]) }catch(e){} step(90);
  { const c=[]; const hid=[]; scene.traverse(o=>{if(o.isMesh&&o.frustumCulled){o.frustumCulled=false;c.push(o)} if(!o.visible){hid.push(o);o.visible=true}}); draw(); c.forEach(o=>o.frustumCulled=true); hid.forEach(o=>o.visible=false) } step(96); hud();
  window.__hall={st,scene,cam,R,hall,out,go,toWing,toHall,toPhoto,leavePhoto,U,pose:p=>{arriving=()=>p},free:()=>{arriving=null},step:ms=>{frame},get now(){return now},get quality(){return quality},get loading(){return loading},all,inWing,facing,span};
  /* going home: from wherever you are you walk back to the platform, turning once on the way; the train comes in as you get there, you walk straight in and look out of its far side, and ../../ride/ride.js takes over. It leaves the way it came */
  let resting=false, wide=0, hurry=false, building=null; const spare=()=>hurry||!window.requestIdleCallback?new Promise(r=>setTimeout(r,hurry?0:40)):new Promise(r=>requestIdleCallback(()=>r(),{timeout:300}));
  const send=o=>{ const rt=new THREE.WebGLRenderTarget(8,8), c=[], v=o.visible; o.visible=true; o.traverse(m=>{if(m.isMesh&&m.frustumCulled){m.frustumCulled=false;c.push(m)}}); R.setRenderTarget(rt);R.render(o,cam);R.setRenderTarget(null);rt.dispose(); c.forEach(m=>m.frustumCulled=true); o.visible=v };
  const station=()=>building=building||(async()=>{ const t=stop.call(); await spare(); const A=await stop.across(spare); for(const o of[t.o,A]){ o.visible=true; try{ await Promise.race([R.compileAsync(o,cam,scene),new Promise(r=>setTimeout(r,2500))]) }catch(e){} o.visible=false } send(t.o); await spare(); const kids=[...A.children]; for(const k of kids){ kids.forEach(o=>o.visible=o===k); send(A); await spare() } kids.forEach(o=>o.visible=true); stop.ready=true })();
  const board=async o=>{ locked=true; hurry=true; hideCrisp(); tag(); await station(); const from={...now}, w=st.w, A=P(0,EYE,small?1.2:-2.6,PI,0), V=(x,z)=>new THREE.Vector3(x,0,z), pts=[V(from.x,from.z)]; let door=0; st.move=null;
    if(w&&Math.abs(from.x)>2){ if(Math.abs(from.x)>SX+1.2)pts.push(V(w.side*(SX+.4),w.z)); pts.push(V(w.side*1.1,w.z+.9)); door=1 } if(A.z-pts[pts.length-1].z>5)pts.push(V(0,Math.min(A.z-1,pts[pts.length-1].z+4))); pts.push(V(A.x,A.z)); const way=new THREE.CatmullRomCurve3(pts,false,'centripetal'), len=way.getLength(), TT=clamp(1.9+len*.062,2.5,4.9);
    if(door){ const d=Math.max(0,Math.abs(from.x)-SX); door=d/len } const k0=Math.max(0,door-.06), k1=door?Math.min(.96,door+Math.max(.22,5/len)):clamp(9/len,.45,.8); homing=true; st.e=null; st.w=null; st.mode='hall'; st.h=st.th=0; hud();
    const L=stop.inTrain(A), T=stop.train, t0=WALK-.15-TT, a=new THREE.Vector3(); let t=t0, inn=0, gone=0, tun=0; from.yaw=near0(from.yaw); const dy=near0(PI-from.yaw); A.yaw=from.yaw+dy; stop.scenery.visible=true;
    arriving=dt=>{ t+=dt*o.pace; const g=stepIn(Math.max(0,t),L); T.o.position.x=-g.s; T.o.visible=g.s<60&&!gone; T.door(g.open); let p; if(t<WALK){ const k=.5-.5*Math.cos(PI*clamp((t-t0)/TT)); way.getPointAt(k,a); p=P(a.x,lerp(from.y,A.y,k),a.z,from.yaw+dy*soft(clamp((k-k0)/(k1-k0))),from.pitch*(1-k)) } else p=stop.inHall(g);
      if(g.turn>0){ wide=wide||cam.fov; const S=o.scale(W,H); cam.fov=lerp(wide,2*Math.atan(H/(2*S*CAR.D))*180/PI,g.turn); cam.updateProjectionMatrix() } if(t>IN&&!inn){ inn=1; o.aboard() } if(t>IN+.3*o.pace)gone=1; const d=Math.max(0,t-IN-.3); if(d>0)p=stop.inHall({x:2.1*d*d,y:CAR.EYE,z:CAR.D-CAR.Z,yaw:0,pitch:0}); if(d>1&&!tun){ tun=1; o.through() } return p } };
  Object.assign(window.__hall,{board,station,stop,rest(){resting=true},unboard(){ if(wide){cam.fov=wide;wide=0;cam.updateProjectionMatrix()} if(stop.train)stop.train.o.visible=false; homing=false; arriving=null;resting=false;locked=false;st.mode='hall';st.w=st.e=null;st.h=st.th=0;now=inHall(0);running=false;run() }});
  const first=wings.find(w=>'#'+w.id===location.hash);
  if(ride&&!Q.has('still')&&!calm){ const zc=stop.z0-(CAR.Z-CAR.D), to=inHall(0), at=x=>P(x,CAR.EYE,zc,0,.02), land=()=>{ arriving=null;now=inHall(0);st.h=0;st.th=0;locked=false;root.classList.add('in'); if(first)toWing(first,{quiet:true}); soon() }, soon=()=>{ if(!navigator.connection?.saveData)setTimeout(()=>{ document.hidden?soon():station() },4500) }; arriving=()=>at(-(PLAT.x-5));
    /* the train pulls in along the platform, the doors open and you walk into the hall */
    ride.arrive({finish:land,begin(o){ let t=0; arriving=dt=>{ t+=dt*o.pace; const w=.5-.5*Math.cos(PI*clamp((t-2.1)/1.8)), z=lerp(zc,to.z,w); o.step({at:clamp(t/1.9),open:smooth(1.8,2.35,t),dz:zc-z}); if(w>=1){ land(); o.done(); return null } return P(-(PLAT.x-5)*Math.pow(1-clamp(t/1.9),2.4),lerp(CAR.EYE,to.y,w),z,0,lerp(.02,to.pitch,w)) } }}).catch(()=>{land();ride.leave(true)}) }
  else { locked=false; root.classList.add('in'); ride?.leave(true); if(first){st.w=null;toWing(first,{quiet:true,cut:true})} }
  run(); addEventListener('gallery-walk',run); cv.addEventListener('webglcontextlost',e=>{e.preventDefault();root.classList.add('as-list')}) }
if(R){R.setClearColor(0xfafbfb,1);start().catch(e=>{console.error(e);root.classList.add('as-list');ride?.leave(true)});}
