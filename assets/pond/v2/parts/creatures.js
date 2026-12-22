/* The koi that jumps: as you start to scroll it leaves the pond, arcs over the water and drops back in with a splash.
   It flies in the garden itself (the pond mirrors it, the bridge and banks can hide it) and its body lies along the curve its head has drawn. */
import { THREE, U, clamp, lerp } from '../kit.js';
import { V } from './koi-paint.js';
import { createKoi } from './koi.js';
const GRAV=11;   // how fast it falls, in garden units: a little over the drops of water, so it reads as heavy
/* w: hooks from world.js (scene, cam, view(), koi, st, launch, clouds, camAt, calm, q) */
export function createCreatures(w){
  const {scene,cam,st,calm,q}=w, K=createKoi(q), NS=K.NS, FN=36, sp=new Float32Array(NS*3), rest=new Float32Array(NS*3), v3=V(), Y=V(0,1,0), X=V(), Z=V(), B=new THREE.Matrix4();
  K.group.traverse(o=>{ if(o.material)o.material.depthTest=true }); scene.add(K.group); K.group.visible=false;
  const fly={on:false,s:Array.from({length:FN},()=>[0,0])};

  /* ---- clouds hung on purpose where the climb begins ---- */
  const mk={hero:1.7,gate:3.8};
  function marks(){ const [,H]=w.view(), top=s=>{const e=document.querySelector(s);return e?(e.getBoundingClientRect().top+scrollY)/H:0}; mk.hero=document.getElementById('top').offsetHeight/H-1; mk.gate=top('#gate'); placeVeils() }
  w.CL.forEach((c,i)=>{ const d=-c.z; if(d>45&&d<79){ const n=79+(i%7)*.3, r=n/d; c.z=-n;c.x*=r;c.w*=r;c.m.position.z=-n;c.m.scale.x*=r;c.m.scale.y*=r } });
  const veils=[], pg=new THREE.PlaneGeometry(1,1);
  { const m=w.small;   // s: how far down the page (screens after the hero) it sits at height y
    (m?[[0,-.38,.24,.40,40,.62],[3,.22,.80,.44,44,.70],[1,.86,.18,.36,42,.60]]:[[0,-.42,.80,.36,40,.42],[4,-.02,.20,.50,44,.34],[3,.40,.74,.46,38,.50],[1,.86,.24,.40,42,.44],[0,1.40,.86,.38,43,.40]]).forEach(([i,s,x,y,d,wd])=>{ const m=new THREE.Mesh(pg,w.mats[i]);m.layers.set(1);m.userData.fade=1;m.onBeforeRender=w.cloudFade;scene.add(m);veils.push({m,i,s,x,y,d,wd,from:'hero'}) }) }
  function placeVeils(){ const [W,H]=w.view(), t=Math.tan(cam.fov*Math.PI/360); for(const v of veils){ const c=w.camAt((mk[v.from]+v.s)*H), asp=w.clouds[v.i].aspect, wd=v.wd*W/H*2*t*v.d; v.m.scale.set(wd,wd/asp,1); v.m.position.set((v.x-.5)*W/H*2*t*v.d,c.y+v.d*(Math.tan(c.pitch)+(.5-v.y)*2*t),c.z-v.d) } }

  /* ---- the jump. The curve is drawn once, from below the water to below the water, with its length measured along the way ---- */
  const N=160, cx=new Float32Array(N+1), cy=new Float32Array(N+1), cl=new Float32Array(N+1), PRE=.34, POST=.62; let j=null, armed=false;
  const along=(d,o)=>{ let a=0,b=N; while(b-a>1){const m=(a+b)>>1;cl[m]>d?b=m:a=m} const u=clamp((d-cl[a])/(cl[b]-cl[a]||1)); o[0]=lerp(cx[a],cx[b],u); o[1]=lerp(cy[a],cy[b],u) };
  const lenAt=t=>{ const f=clamp((t+PRE)/(j.T+PRE+POST))*N, i=Math.min(N-1,f|0); return lerp(cl[i],cl[i+1],f-i) };
  function jump(){ const m=w.small, k=w.koi[0], h=m?2.0:2.25, T=2*Math.sqrt(2*h/GRAV), far=m?2.7:4.1, L=m?1.85:2.15, turn=.54;
    // from where that fish really is, if it can be seen there, toward the side with more room and a little away from you
    const x=clamp(k.x,m?-1.5:-2.6,m?1.5:2.6), z=clamp(k.z,m?2.0:2.2,m?3.6:4.2), dir=x>0?-1:1, dx=dir*Math.cos(turn), dz=-Math.sin(turn);
    j={t:-.09,T,L,h,x,z,dx,dz,far,dir,out:false,back:false,beat:1.2}; fly.on=true;
    if(dir>0)X.set(dx,0,dz); else X.set(-dx,0,-dz); Z.crossVectors(X,Y); B.makeBasis(X,Y,Z); K.group.quaternion.setFromRotationMatrix(B); K.group.position.set(x,0,z);
    for(let i=0;i<=N;i++){ const t=-PRE+(T+PRE+POST)*i/N, u=t/T; cx[i]=dir*far*u; cy[i]=4*h*u*(1-u); cl[i]=i?cl[i-1]+Math.hypot(cx[i]-cx[i-1],cy[i]-cy[i-1]):0 } }
  const P=[0,0];
  function pose(t){ const L=j.L, head=lenAt(j.t); for(let i=0;i<NS;i++){ along(head-i/(NS-1)*L,P); sp[i*3]=P[0];sp[i*3+1]=P[1];sp[i*3+2]=0 }
    rest.set(sp);   // one travelling wave, measured across the resting line
    for(let i=NS-1;i>0;i--){ const s=i/(NS-1),a=Math.max(0,i-3)*3,b=Math.min(NS-1,i+3)*3; let x=rest[a]-rest[b],y=rest[a+1]-rest[b+1]; const l=Math.hypot(x,y)||1,o=L*(.006+.060*Math.pow(s,1.6))*Math.sin(j.beat-s*5.4); sp[i*3]-=y/l*o*.8; sp[i*3+1]+=x/l*o*.8; sp[i*3+2]+=L*.075*Math.pow(s,1.5)*Math.sin(j.beat-s*5.4+.6) }
    K.pose(sp,L,j.beat-4.2,t,.12*j.dir); K.group.updateMatrixWorld();
    const [W,H]=w.view(); for(let i=0;i<FN;i++){ const k=Math.round(i/(FN-1)*.95*(NS-1))*3; v3.set(sp[k],sp[k+1],sp[k+2]).applyMatrix4(K.group.matrixWorld).project(cam); fly.s[i][0]=(v3.x*.5+.5)*W; fly.s[i][1]=(.5-v3.y*.5)*H } }

  function step(dt){ const y=scrollY; if(calm)return; if(!fly.on){ if(y<3&&st.p<.004)armed=true; else if(armed&&y>8){ armed=false; if(st.p<.3)jump() } }
    if(!fly.on)return; j.t+=dt; j.beat+=dt*11; const k=w.koi[0];
    if(!j.out&&j.t>=0){ j.out=true; w.launch({x:j.x,z:j.z},.70,true) }
    if(!j.back&&j.t>=j.T){ j.back=true; w.launch({x:j.x+j.dx*j.far,z:j.z+j.dz*j.far},1.08,true) }
    if(j.t>j.T+.40){ fly.on=false; K.group.visible=false; k.x=j.x+j.dx*(j.far+1); k.z=j.z+j.dz*(j.far+1); w.settle(k,Math.atan2(j.dz,j.dx)); return }   // under again: the pond's own fish swims on from there
    pose(U.time.value); K.group.visible=true }
  /* draw it once before the page is shown, so nothing has to compile or upload mid-jump */
  function warm(R){ armed=true; jump(); j.t=j.T/2; pose(0); K.group.visible=true; R.render(scene,cam); K.group.visible=false; fly.on=false; j=null; armed=false }
  return {step,marks,warm,fK:{get visible(){return K.group.visible}},fly,K,state:()=>({on:fly.on,t:j?.t,T:j?.T,armed})} }
