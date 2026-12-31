// Snow that keeps building up, and the city plow that comes by and leaves a ridge across the driveways
import * as THREE from 'three';
import {SPECS} from './vehicles.js';
import {boxBox} from './tractor.js';
/** adds what has fallen, one 32 m tile at a time: often near the driver, now and then far away */
export class Fall{
  constructor(map,snow){Object.assign(this,{map,snow,T:256,total:0,i:0,t:0});this.nx=Math.ceil(map.nx/256);this.nz=Math.ceil(map.nz/256);this.last=new Float64Array(this.nx*this.nz)}
  /** snowing 0..1. Light snow is about a centimetre a minute */
  step(dt,snowing,tr,traffic){const r=snowing>.02?snowing*.0004:0;this.rate=r;this.total+=r*dt;this.t+=dt;if(this.t<.08||!r)return;this.t=0;const {nx,nz,map}=this,n=nx*nz;let k;if(this.i++%3){const a=(this.i*7)%9,x=Math.floor((tr.x-map.x0)/32)+a%3-1,z=Math.floor((tr.z-map.z0)/32)+(a/3|0)-1;if(x<0||z<0||x>=nx||z>=nz)return;k=z*nx+x}else k=this.far=((this.far??0)+1)%n;this.tile(k,traffic)}
  tile(k,traffic){const {map,snow,T}=this,add=this.total-this.last[k];if(add<.00025)return;this.last[k]=this.total;const {d,c}=snow,{splat,aux}=map,i0=(k%this.nx)*T,k0=(k/this.nx|0)*T,i1=Math.min(map.nx,i0+T),k1=Math.min(map.nz,k0+T),f=Math.min(.9,add*22);
    for(let z=k0;z<k1;z++)for(let x=i0,o=z*map.nx+i0;x<i1;x++,o++){const v=d[o],road=splat[o*4]>127;if(v>(road&&traffic?.05:.62))continue;d[o]=v+add*(1-.82*aux[o*3+1]/255)*(road&&traffic?.35:1);c[o]-=c[o]*f}snow.mark(i0,k0,i1-1,k1-1)}
}
const Q=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0);
/** drives itself round the four streets, on the right, blade down */
export class CityPlow{
  constructor(a){Object.assign(this,a);this.on=false;this.wait=35;this.k=-1;this.box=[];const {map}=this;this.off=1.95;this.runs=[];for(const [name,pl] of Object.entries(map.L.roads)){const p=pl.filter(p=>Math.abs(p[0])<map.W/2-8&&Math.abs(p[1])<map.D/2-8);if(p.length>2)for(const l of [p,[...p].reverse()])this.runs.push({name,p:this.lane(l)})}}
  /** the line the truck follows, one point every half metre */
  lane(l){const o=[];for(let i=1;i<l.length;i++){const [ax,az]=l[i-1],[bx,bz]=l[i],L=Math.hypot(bx-ax,bz-az);if(L<.05)continue;const ux=(bx-ax)/L,uz=(bz-az)/L;for(let s=0;s<L;s+=.5)o.push([ax+ux*s-uz*this.off,az+uz*s+ux*this.off])}return o.map((_,i)=>{let x=0,z=0,n=0;for(let k=Math.max(0,i-6);k<=Math.min(o.length-1,i+6);k++){x+=o[k][0];z+=o[k][1];n++}return [x/n,z/n]})}
  stop(){if(!this.on)return;this.on=false;this.box=[];const b=this.rig.bodies.plow;if(b&&this.garage.id!=='plow')b.g.visible=false;this.wait=50}
  async begin(){this.busy=true;try{if(!await this.garage.ready('plow')||this.garage.id==='plow')return;const far=this.runs.map((r,i)=>[Math.hypot(r.p[0][0]-this.tr.x,r.p[0][1]-this.tr.z),i]).filter(([d,i])=>d>55&&i!==this.k);if(!far.length){this.wait=8;return}
      // come down the street the driver is working on first
      const pass=i=>Math.min(...this.runs[i].p.map(p=>Math.hypot(p[0]-this.tr.x,p[1]-this.tr.z)));far.sort((a,b)=>pass(a[1])-pass(b[1]));const pick=far[Math.random()<.65?0:Math.random()*far.length|0][1];this.k=pick;const p=this.path=this.runs[pick].p;this.s=0;this.v=5;this.x=p[0][0];this.z=p[0][1];this.yaw=Math.atan2(p[12][0]-p[0][0],p[12][1]-p[0][1]);this.odo=0;this.cut=0;this.on=true;const b=this.rig.bodies.plow;b.g.visible=true;for(const [k,a] of [['blade_swing',-.5],['blade_lift',0],['wing',0]])if(b.n[k])b.n[k].quaternion.copy(b.rest[k].q).multiply(Q.setFromAxisAngle(Y,a))}finally{this.busy=false}}
  /** how far it can drive before it would come near anything. Looks along its own path at the whole outline of your machine and where that is heading, not one point of it */
  clear(){const {tr,path:p,solids}=this,you=this.parts().map(b=>{const [x,z]=tr.pt(b.x||0,b.z);return {x,z,yaw:tr.yaw+(b.yaw||0),hw:b.hw,hl:b.hl}}),n=Math.sin(tr.yaw),c=Math.cos(tr.yaw),v=tr.vs;
    let a=1e9,b=-1e9,w=0;for(const o of tr.S.boxes){a=Math.min(a,o.z-o.hl);b=Math.max(b,o.z+o.hl);w=Math.max(w,o.hw+Math.abs(o.x||0))}
    a-=2+Math.max(0,-v)*2.5;b+=2+Math.max(0,v)*2.5;const m=(a+b)/2,room={x:tr.x+n*m,z:tr.z+c*m,yaw:tr.yaw,hw:w+.4,hl:(b-a)/2};
    // machines and cars you left standing on the road count too
    const left=solids.near(this.x+Math.sin(this.yaw)*12,this.z+Math.cos(this.yaw)*12,16).filter(o=>o.kind==='own'||o.kind==='car');
    const at=(x,z,yaw,g,back)=>{const s=Math.sin(yaw),k=Math.cos(yaw),z0=back?-2.1:3,z1=7.1+g,q=(z0+z1)/2;return {x:x+s*q-k*.35,z:z+k*q+s*.35,yaw,hw:2.05+g,hl:(z1-z0)/2}};
    const hit=(o,l)=>l.some(y=>boxBox(o,y)),now=at(this.x,this.z,this.yaw,.5),beside=(tr.x-this.x)*Math.sin(this.yaw)+(tr.z-this.z)*Math.cos(this.yaw)<6,past=beside&&hit(now,[room]);if(hit(now,you))return 0;
    for(let d=0;d<26;d++){const i=(this.s+d)*2|0;if(i+8>=p.length)break;const e=p[i],f=p[i+8],yaw=d?Math.atan2(f[0]-e[0],f[1]-e[1]):this.yaw,o=at(d?e[0]:this.x,d?e[1]:this.z,yaw,.5);if(hit(o,past?you:[room]))return d;const t={...o,hw:1.75};if(left.length&&hit(t,left))return d}return 99}
  step(dt,allowed){if(!allowed){this.stop();return}if(!this.on){this.wait-=dt;if(this.wait<0&&!this.busy)this.begin();return}
    const {map,path:p,tr}=this,i=Math.min(p.length-1,(this.s*2|0)+11),t=p[i],dx=tr.x-this.x,dz=tr.z-this.z,c=Math.cos(this.yaw),n=Math.sin(this.yaw);
    // it slows down early, stops short of anyone in its way and waits
    const free=Math.hypot(dx,dz)<60?this.clear():99,go=Math.min(6,Math.sqrt(Math.max(0,free-2.5)*5));this.v=Math.max(0,this.v+Math.max((free<4?-14:-7)*dt,Math.min(1.6*dt,go-this.v)));if(this.v<.05&&go<.1)this.v=0;const ds=this.v*dt;
    this.held=this.v<.1?(this.held||0)+dt:0;if(this.held>40&&Math.hypot(dx,dz)>50){this.stop();return}this.s+=ds;this.odo+=ds;
    const want=Math.atan2(t[0]-this.x,t[1]-this.z);let e=want-this.yaw;e=Math.atan2(Math.sin(e),Math.cos(e));const st=Math.max(-.6,Math.min(.6,Math.atan(9.2*Math.sin(e)/5.5)));this.yaw+=ds*Math.tan(st)/4.6;this.x+=Math.sin(this.yaw)*ds;this.z+=Math.cos(this.yaw)*ds;this.pose(st);
    this.cut+=ds;if(this.cut>.3){this.plow(this.cut);this.cut=0}this.box=SPECS.plow.boxes.map(b=>({x:this.x+n*b.z,z:this.z+c*b.z,yaw:this.yaw,hw:b.hw,hl:b.hl,top:99,kind:'plow'}));
    if(this.s*2>p.length-14){this.v=0;if(Math.hypot(dx,dz)>50){this.stop()}}}
  pose(st){const {map}=this,b=this.rig.bodies.plow,s=Math.sin(this.yaw),c=Math.cos(this.yaw),y0=map.h(this.x,this.z),y1=map.h(this.x+s*4.6,this.z+c*4.6);b.g.position.set(this.x,y0,this.z);b.g.rotation.set(-Math.atan2(y1-y0,4.6),this.yaw,0);for(const w of ['FL','FR','RL','RR'])b.n['wheel_'+w]?.rotation.set(this.odo/.52%6.2832,w[0]==='F'?st:0,0);b.g.updateMatrixWorld(true)}
  plow(ds){const {map,snow}=this,s=Math.sin(this.yaw),c=Math.cos(this.yaw),R=map.L.roadHalf-this.off,x=this.x+s*6.6,z=this.z+c*6.6;let vol=0;const A=map.SS**2,{d,c:ch}=snow,mid=(1.7-R)/2,hw=(1.7+R)/2;
    snow.rect(x+c*mid,z-s*mid,this.yaw,hw+.1,ds/2+.14,o=>{if(map.splat[o*4]<110)return;const f=.006;if(d[o]>f){vol+=(d[o]-f)*A;d[o]=f;ch[o]=Math.max(ch[o],.8)}});
    const e=R+.55,px=x-c*e-s*1.5,pz=z+s*e-c*1.5;if(snow.at(px,pz)<.42)snow.pile(px+(Math.random()-.5)*.2,pz+(Math.random()-.5)*.2,.5,Math.min(.16,vol*.42)+ds*.075,.95);snow.relax(px,pz,.8);
    if(this.v>3&&Math.random()<.7)this.plume.emit(px,map.h(px,pz)+.5,pz,-c*2.4+s*2,1+Math.random(),s*2.4+c*2,.25+Math.random()*.3,1,.3,0);this.game.ridge(px,pz)}
}
