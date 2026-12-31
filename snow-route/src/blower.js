// Inverted PTO blower: faces the tractor, gathers snow as you pull forward, throws it where the chute points. Volume is conserved.
import * as THREE from 'three';
import {attribute,vec2,vec3,vec4,float,uv,positionGeometry,cameraViewMatrix,cameraProjectionMatrix,smoothstep,length,mix,mrt,hash,instanceIndex,time,fract,sin,uniform,cameraPosition,positionWorld,clamp,max,exp,texture,step,abs,cos,floor} from 'three/tsl';
import {U,noiseTex,ghost} from './env.js';
const clamp1=(v,a,b)=>v<a?a:v>b?b:v;
export class Blower{
  constructor(tr,snow,map){Object.assign(this,{tr,snow,map,h:0,target:0,chute:Math.PI*.5,chuteT:Math.PI*.5,defl:.5,deflT:.5,hopper:0,spin:0,packets:[],flow:0,thrown:0,dens:1});this.Z=-1.62;this.HW=1.175;this.big=1}
  /** the 2.9 m housing: takes a wider bite and moves more snow */
  widen(){this.HW=1.45;this.big=1.3}
  /** chute angle runs from ahead-left, round behind, to ahead-right (radians, a quarter turn is straight left). It cannot swing across the cab */
  turn(d){this.chuteT=clamp1(this.chuteT+d,.42,Math.PI*2-.42)}
  /** where the snow will come down, in metres from the chute */
  reach(d=this.defl){d=Math.round(d*256)/256;const C=this.rc??=new Map();if(!C.has(d)){const e=.349-(.42-.78*d),sp=3+13.5*(.5+.5*d);let x=0,y=2.3,u=Math.cos(e)*sp,v=Math.sin(e)*sp;for(let i=0;i<400&&y>.3;i++){const q=.022*Math.hypot(u,v);u-=u*q*.02;v-=(9.81+v*q)*.02;x+=u*.02;y+=v*.02}C.set(d,x)}return C.get(d)}
  // h: 0 carried, 1 on the ground
  step(dt){const {tr,snow,map}=this;this.h+=clamp1(this.target-this.h,-dt*1.05,dt*1.05);tr.tool=this.h;this.chute+=clamp1(this.chuteT-this.chute,-dt*2.2,dt*2.2);this.defl+=clamp1(this.deflT-this.defl,-dt*.9,dt*.9);this.spin+=tr.ptoN*dt*56;
    const lift=(1-this.h)*.52,[cx,cz]=tr.pt(0,this.Z),fwd=tr.vs>.04,back=tr.vs<-.04;let got=0;tr.resist=0;
    if(this.h>.35){
      if(fwd||tr.pto&&Math.abs(tr.vs)<.05){got=snow.carve(cx,cz,tr.yaw,this.HW,.24,lift);this.hopper+=got;if(got>0)this.dens+=(snow.weight-this.dens)*Math.min(1,dt*6);
        // it scrapes, and the auger bites harder the more it is fed
        if(this.h>.9)tr.resist+=1300+got*this.dens/Math.max(dt,.004)*1000}
      else if(back&&this.h>.75){ // backing up with it down: the housing bulldozes
        const [bx,bz]=tr.pt(0,this.Z-1.05),v=snow.carve(bx,bz,tr.yaw,this.HW+.03,.22,lift+.02);if(v>0){let deep=0;const at=[-.93,-.31,.31,.93].map(u=>{const a=tr.pt(u,this.Z-1.55);deep+=snow.at(a[0],a[1])/4;return a});
          // it can only push a heap about knee high: past that the snow rolls off both ends
          const over=clamp1((deep-.35)/.3,0,1);for(const a of at)snow.pile(a[0],a[1],.5,v*(1-over)/4,.85);
          if(over>0)for(const e of [-1,1]){const a=tr.pt(e*(this.HW+.45+Math.random()*.5),this.Z-1.1-Math.random()*.7);snow.pile(a[0],a[1],.55,v*over/2,.85);snow.relax(a[0],a[1],1.1)}
          const m=tr.pt(0,this.Z-1.7);snow.relax(m[0],m[1],1.7);tr.resist+=deep*16000}
        tr.resist+=9000+v*120000}
    }
    const cap=2.7*this.big*Math.max(0,tr.ptoN-.35)/.65*dt,out=tr.ptoN>.4&&!(this.wait&&this.hopper<.5*this.big)?Math.min(this.hopper,cap):0;this.hopper-=out;this.flow+=(out/dt-this.flow)*Math.min(1,dt*5);tr.ptoLoad=this.flow*this.dens*31000*(1+.3*Math.sin(this.spin*3))+this.hopper*9000;
    // more than it can swallow rides up in front and spills off both ends
    const full=.6*this.big;if(this.hopper>full||(!tr.pto&&this.hopper>.24)){const s=(this.hopper-(tr.pto?full:.24))*Math.min(1,dt*5);if(s>.0008){this.hopper-=s;for(const e of [-1,1]){const [x,z]=tr.pt(e*(this.HW+.16+Math.random()*.12),this.Z+.1+Math.random()*.4);snow.pile(x,z,.3,s/2,.9)}}tr.resist+=this.hopper*9000}
    if(this.h<.3&&this.hopper>.01&&!tr.pto){const [x,z]=tr.pt((Math.random()-.5)*1.6,this.Z);const s=Math.min(this.hopper,dt*.5);this.hopper-=s;snow.pile(x,z,.35,s,.9)}
    return out}
}
/** Snow in the air: packets carry the volume, sprites carry the look */
export class Plume{
  constructor(scene,map,snow,n=2600){Object.assign(this,{map,snow,n,i:0,packets:[]});const g=new THREE.InstancedBufferGeometry(),b=new THREE.PlaneGeometry(1,1);g.setAttribute('position',b.attributes.position);g.setAttribute('uv',b.attributes.uv);g.setIndex(b.index);this.p=new Float32Array(n*4);this.q=new Float32Array(n*4);this.v=new Float32Array(n*3);this.life=new Float32Array(n);this.max=new Float32Array(n).fill(1);this.kind=new Uint8Array(n);
    this.a=new THREE.InstancedBufferAttribute(this.p,4).setUsage(THREE.DynamicDrawUsage);this.b=new THREE.InstancedBufferAttribute(this.q,4).setUsage(THREE.DynamicDrawUsage);g.setAttribute('ip',this.a);g.setAttribute('iq',this.b);g.instanceCount=n;
    const m=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false}),ip=attribute('ip','vec4'),iq=attribute('iq','vec4'),c=cos(iq.y),s=sin(iq.y),l=positionGeometry.xy,r=vec2(l.x.mul(c).sub(l.y.mul(s)),l.x.mul(s).add(l.y.mul(c))),view=cameraViewMatrix.mul(vec4(ip.xyz,1)),vv=cameraViewMatrix.mul(vec4(attribute('iq','vec4').z,0,iq.w,0)).xy;
    m.vertexNode=cameraProjectionMatrix.mul(vec4(view.xy.add(r.mul(ip.w)),view.z,1));const d=uv().sub(.5),puff=texture(noiseTex,uv().mul(.42).add(vec2(ip.w.mul(3.1),iq.y))).r,o=smoothstep(.5,.08,length(d).add(puff.sub(.5).mul(.34)));
    m.colorNode=U.sunColor.mul(U.sunI).mul(.20).mul(puff.mul(.7).add(.6)).add(U.skyAmb.mul(.62)).add(vec3(1,.95,.88).mul(this.lit=uniform(0)));m.opacityNode=o.mul(iq.x);ghost(m);this.mesh=new THREE.Mesh(g,m);this.mesh.frustumCulled=false;this.mesh.renderOrder=5;scene.add(this.mesh)}
  emit(x,y,z,vx,vy,vz,size,life,alpha,kind=0){const i=this.i=(this.i+1)%this.n;this.p[i*4]=x;this.p[i*4+1]=y;this.p[i*4+2]=z;this.p[i*4+3]=size;this.v[i*3]=vx;this.v[i*3+1]=vy;this.v[i*3+2]=vz;this.life[i]=life;this.max[i]=life;this.q[i*4]=alpha;this.q[i*4+1]=Math.random()*6.28;this.q[i*4+2]=alpha;this.kind[i]=kind}
  /** throw `vol` m3 from the chute mouth */
  throw(o,d,vol,power,dt,ref){const r=()=>Math.random()-.5,sp=3+13.5*power;let v=vol;const k=Math.min(5,Math.ceil(vol/.006));for(let i=0;i<k;i++){const s=sp*(.86+Math.random()*.2);this.packets.push({x:o.x,y:o.y,z:o.z,vx:d.x*s+r()*1.1+ref.x,vy:d.y*s+r()*.9,vz:d.z*s+r()*1.1+ref.z,vol:v/k,t:0})}
    const n=Math.min(16,6+vol*600);for(let i=0;i<n;i++){const s=sp*(.80+Math.random()*.28),t=Math.random()*dt;this.emit(o.x+d.x*s*t+r()*.16,o.y+d.y*s*t+r()*.14,o.z+d.z*s*t+r()*.16,d.x*s+r()*1.7+ref.x,d.y*s+r()*1.5,d.z*s+r()*1.7+ref.z,.16+Math.random()*.2,1.5+Math.random()*.9,.62,0)}
    if(Math.random()<.8)this.emit(o.x+d.x*1.4,o.y+d.y*1.4,o.z+d.z*1.4,d.x*sp*.45+r()*2,d.y*sp*.42+r(),d.z*sp*.45+r()*2,.8+Math.random()*.7,2.4+Math.random()*1.5,.085,1)}
  puff(x,y,z,n=4,s=1){for(let i=0;i<n;i++)this.emit(x+(Math.random()-.5)*.5,y+Math.random()*.15,z+(Math.random()-.5)*.5,(Math.random()-.5)*1.4*s,.5+Math.random()*1.2*s,(Math.random()-.5)*1.4*s,.2+Math.random()*.35,.7+Math.random()*.6,.2,1)}
  step(dt,hit,land){const w=U.wind.value,{map,snow,p,q,v,life,max}=this;
    for(let i=this.packets.length-1;i>=0;i--){const k=this.packets[i];k.t+=dt;const s=Math.hypot(k.vx,k.vy,k.vz),dr=.022*s;k.vx+=(-k.vx*dr+(w.x-k.vx)*.12)*dt;k.vy+=(-9.81-k.vy*dr)*dt;k.vz+=(-k.vz*dr+(w.y-k.vz)*.12)*dt;k.x+=k.vx*dt;k.y+=k.vy*dt;k.z+=k.vz*dt;const g=map.h(k.x,k.z)+snow.at(k.x,k.z);const o=k.t>.12?hit(k):null;
      if(o||k.y<g){land(k,o);if(!(o&&o.kind==='car')){let x=k.x,z=k.z;if(o){x-=k.vx*.05;z-=k.vz*.05}snow.pile(x,z,.34+Math.random()*.34,k.vol*.58,.95)}if(Math.random()<.4)this.puff(k.x,Math.max(g,k.y),k.z,1,1.1);this.packets.splice(i,1)}else if(k.t>6)this.packets.splice(i,1)}
    for(let i=0;i<this.n;i++){if(life[i]<=0){if(p[i*4+3]!==0)p[i*4+3]=0;continue}life[i]-=dt;const j=i*3,o=i*4,mist=this.kind[i],dg=mist?1.9:.42;v[j]+=((w.x-v[j])*dg)*dt;v[j+1]+=((mist?-.55:-9.81*.92)-v[j+1]*(mist?1.9:.25))*dt;v[j+2]+=((w.y-v[j+2])*dg)*dt;p[o]+=v[j]*dt;p[o+1]+=v[j+1]*dt;p[o+2]+=v[j+2]*dt;p[o+3]+=dt*(mist?.75:.24);const f=life[i]/max[i];q[o]=q[o+2]*Math.min(1,f*2.2);if(p[o+1]<map.h(p[o],p[o+2])+snow.at(p[o],p[o+2])-.05){if(mist){v[j+1]=Math.abs(v[j+1])*.2}else{life[i]=Math.min(life[i],.05)}}if(life[i]<=0)p[o+3]=0}
    this.a.needsUpdate=true;this.b.needsUpdate=true}
}
/** Falling snow, wrapped around the camera and kept out of the cab */
export class Flakes{
  constructor(scene,n){const g=new THREE.InstancedBufferGeometry(),b=new THREE.PlaneGeometry(1,1);g.setAttribute('position',b.attributes.position);g.setAttribute('uv',b.attributes.uv);g.setIndex(b.index);const s=new Float32Array(n*4);for(let i=0;i<n*4;i++)s[i]=Math.random();g.setAttribute('seed',new THREE.InstancedBufferAttribute(s,4));g.instanceCount=n;this.off=uniform(new THREE.Vector3());this.cab=uniform(new THREE.Matrix4());this.inCab=uniform(0);this.vel=uniform(new THREE.Vector2());
    const m=new THREE.MeshBasicNodeMaterial({transparent:true,depthWrite:false}),sd=attribute('seed','vec4'),B=vec3(26,14,26),sway=vec3(sin(time.mul(sd.w.mul(1.3).add(.6)).add(sd.x.mul(40))),0,cos(time.mul(sd.w.mul(1.1).add(.5)).add(sd.z.mul(40)))).mul(.28);
    const raw=sd.xyz.mul(B).add(this.off.mul(vec3(1,sd.w.mul(.5).add(.75),1))).add(sway),rel=fract(raw.sub(cameraPosition).div(B)).sub(.5).mul(B),wp=rel.add(cameraPosition),lc=this.cab.mul(vec4(wp,1)).xyz,inside=step(abs(lc.x),.95).mul(step(-.75,lc.z)).mul(step(lc.z,1.35)).mul(step(.9,lc.y)).mul(step(lc.y,2.95)),view=cameraViewMatrix.mul(vec4(wp,1));
    const vis=step(sd.y.add(sd.x).fract(),U.snowing).mul(inside.oneMinus()),size=sd.w.mul(.022).add(.018).mul(U.snowing.mul(.7).add(1)).mul(vis).mul(smoothstep(.35,1.1,length(rel)));const l=positionGeometry.xy,st=vec2(this.vel.x.mul(.02),float(1));m.vertexNode=cameraProjectionMatrix.mul(vec4(view.xy.add(vec2(l.x,l.y.mul(this.vel.y.mul(.22).add(1))).mul(size)),view.z,1));
    m.colorNode=U.skyAmb.mul(.85).add(U.sunColor.mul(U.sunI).mul(.12)).add(vec3(1,.95,.88).mul(this.lit=uniform(0)));m.opacityNode=smoothstep(.5,.12,length(uv().sub(.5))).mul(.82);ghost(m);this.mesh=new THREE.Mesh(g,m);this.mesh.frustumCulled=false;this.mesh.renderOrder=6;scene.add(this.mesh)}
  step(dt,speed){const w=U.wind.value;this.off.value.x+=w.x*dt;this.off.value.z+=w.y*dt;this.off.value.y-=(1.15+U.snowing.value*.5)*dt;this.mesh.visible=U.snowing.value>.01;this.vel.value.set(w.x,Math.min(4,Math.hypot(w.x,w.y)*.2+speed*.15))}}
