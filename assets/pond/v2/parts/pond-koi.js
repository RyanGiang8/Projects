/* How the koi in the pond swim: a few strokes, then a glide. The heading only changes through a smoothed curvature, so every
   turn is a wide arc, and the body lies along the path the head has really taken. */
import { clamp, lerp, smooth } from '../kit.js';
const STEP=1/120, GAP=.035, TR=72, NP=12, wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
/* w: koi, food, ptr(), time(), ripple, shore, draw(k,i,opts) */
export function createSchool(w){
  const {koi,food,shore}=w;
  const seed=k=>{for(let i=0;i<TR;i++){k.tr[i*2]=k.x-Math.cos(k.a)*(TR-1-i)*GAP;k.tr[i*2+1]=k.z-Math.sin(k.a)*(TR-1-i)*GAP}k.tn=0;k.th=0};
  koi.forEach((k,i)=>{k.tr=new Float32Array(TR*2);k.c=k.cc=0;k.am=.5;k.th=0;k.al=1;k.cy=(i*1.37)%3.4;k.T=2.7+(i*.618%1)*1.5;k.go=0;k.hx=Math.cos(k.a);k.hz=Math.sin(k.a);seed(k)});
  const ang=(k,want)=>Math.atan2(want[1],want[0]), W=[0,0];
  function plan(k,i,t,dt){ // where it would like to head, as a direction that is itself smoothed
    let tx=null,tz=0,go=0,bd=9,near=null; for(const f of food){const d=Math.hypot(f.x-k.x,f.z-k.z);if(d<bd){bd=d;tx=f.x;tz=f.z;go=1;near=f}}
    if(near&&bd<.26){const j=food.indexOf(near);food.splice(j,1);w.ripple(near.x,near.z,.55)}
    const p=w.ptr(); if(!go&&p&&t-p.t<2.5&&i%3){const d=Math.hypot(p.x-k.x,p.z-k.z);if(d<5.5&&d>.9){tx=p.x;tz=p.z;go=.4}}
    k.w+=(Math.sin(t*.23+k.ph*3)+Math.sin(t*.13+k.ph))*dt*.24; let dx=Math.cos(k.w),dz=Math.sin(k.w); if(tx!=null){const l=Math.hypot(tx-k.x,tz-k.z)||1;dx=(tx-k.x)/l;dz=(tz-k.z)/l}
    let edge=0; for(const r of[.6,1.3,2.1]){const s=shore(k.x+Math.cos(k.a)*r,k.z+Math.sin(k.a)*r);edge=Math.max(edge,smooth(-3.3,-1.1,s)*(1.25-r*.25))} edge=Math.max(edge,smooth(-4,-5.6,k.z)); edge=clamp(edge*(go===1?.45:1));
    if(edge>0){const cx=Math.cos(k.ph)*2.6-k.x,cz=2.4+Math.sin(k.ph)*2-k.z,l=Math.hypot(cx,cz)||1;dx=lerp(dx,cx/l*1.6,edge);dz=lerp(dz,cz/l*1.6,edge);if(edge>.5&&go<1)k.w+=wrap(Math.atan2(cz,cx)-k.w)*dt*1.5}
    for(const o of koi){if(o===k)continue;const ax=k.x-o.x,az=k.z-o.z,d=ax*ax+az*az;if(d<1.7&&d>1e-4){const f=.42*(1-d/1.7)/Math.sqrt(d);dx+=ax*f;dz+=az*f}}
    const e=1-Math.exp(-dt*3); k.hx+=(dx-k.hx)*e;k.hz+=(dz-k.hz)*e; k.go+=(go-k.go)*(1-Math.exp(-dt*2.2)); k.edge=(k.edge||0)+(edge-(k.edge||0))*e }
  function step(dt,hide){ const t=w.time(), n=Math.max(1,Math.ceil(dt/STEP)), h=dt/n;
    koi.forEach((k,i)=>{ if(dt>0)plan(k,i,t,dt); if(dt>0)for(let r=0;r<n;r++){
        k.cy+=h*(1+k.go*.8); const u=(k.cy%k.T)/k.T, stroke=smooth(0,.10,u)*(1-smooth(.36,.60,u)), push=Math.max(stroke,k.go);       // strokes, then a glide
        k.am+=(.18+.82*push-k.am)*(1-Math.exp(-h*3.2)); k.v+=(push*(.62+k.go*1.35)-k.v*(.62+k.go*.35)+.10)*h*1.15; k.v=Math.max(.12,k.v);
        const da=wrap(Math.atan2(k.hz,k.hx)-k.a), mx=(.62+.55*k.go+.7*k.edge)/k.L, want=clamp(da*1.05/k.L,-mx,mx); k.cc+=((want-k.c)*16-8*k.cc)*h; k.c+=k.cc*h; k.a+=k.c*k.v*h;
        k.sw+=h*(1.5+3.6*k.am+k.v*2.2); const s=k.v*h; k.x+=Math.cos(k.a)*s;k.z+=Math.sin(k.a)*s;k.th+=s; while(k.th>=GAP){k.th-=GAP;k.tr[k.tn*2]=k.x-Math.cos(k.a)*k.th;k.tr[k.tn*2+1]=k.z-Math.sin(k.a)*k.th;k.tn=(k.tn+1)%TR} }
      for(let j=0;j<NP;j++){ const d=j*k.L/(NP-1), P=k.s[j]; if(d<=k.th){const a=((k.tn-1+TR)%TR)*2,u=k.th>1e-5?d/k.th:0;P[0]=lerp(k.x,k.tr[a],u);P[1]=lerp(k.z,k.tr[a+1],u)} else {const f=(d-k.th)/GAP,b=Math.min(TR-2,f|0),u=Math.min(1,f-b),a=((k.tn-1-b+TR*2)%TR)*2,c=((k.tn-2-b+TR*2)%TR)*2;P[0]=lerp(k.tr[a],k.tr[c],u);P[1]=lerp(k.tr[a+1],k.tr[c+1],u)} }
      k.al=Math.min(1,k.al+dt*1.6); w.draw(k,.020*k.L+.052*k.L*k.am*(1+k.go*.3),k.al,!(i===0&&hide)) }) }
  /* a koi dropping back in from the air: it surfaces already swimming, so nothing snaps */
  function settle(k,a){ k.a=a??Math.atan2(2.4-k.z,-k.x*.6)+.35; k.w=k.a;k.hx=Math.cos(k.a);k.hz=Math.sin(k.a);k.v=1.1;k.c=k.cc=0;k.al=0;seed(k) }
  return {step,settle} }
