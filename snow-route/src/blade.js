// A plow blade: snow gathers in front of it, slides along to the trailing end and leaves a windrow. Fresh snow packs down to under half as it is pushed; nothing else is lost, so what you push has to go somewhere.
import * as THREE from 'three';import {speck} from './half.js';
import {material} from './materials.js';
const cl=(v,a,b)=>v<a?a:v>b?b:v,N=16,HEAP=[[.3,.26],[.65,.32],[1.05,.26],[1.45,.16]];
/** one cutting edge. o: {x,z,hw,h,cap} in the vehicle's frame, yaw is set each step. +yaw faces the driver's left and casts left */
class Edge{
  constructor(tr,snow,map,scene,o){Object.assign(this,{tr,snow,map,x:0,yaw:0,h:.8},o);this.bin=new Float32Array(N);this.vol=0;this.len=0;this.out=0;const U=33,V=8;this.U=U;this.V=V;const g=new THREE.BufferGeometry(),ix=[];this.pos=new Float32Array(U*V*3);g.setAttribute('position',new THREE.BufferAttribute(this.pos,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(U*V*3),3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(U*V*2),2));
    for(let i=0;i<U-1;i++)for(let k=0;k<V-1;k++){const a=i*V+k,b=a+V;ix.push(a,a+1,b,b,a+1,b+1)}g.setIndex(ix);this.mesh=new THREE.Mesh(g,material('snow_heap'));this.mesh.frustumCulled=false;this.mesh.castShadow=this.mesh.receiveShadow=true;this.mesh.visible=false;scene?.add(this.mesh)}
  at(u,v=0){const [cx,cz]=this.tr.pt(this.x,this.z),a=this.tr.yaw+this.yaw,c=Math.cos(a),s=Math.sin(a);return [cx+u*c+v*s,cz-u*s+v*c]}
  /** v: speed ahead. lift: metres off the ground. returns the push needed, N */
  step(dt,v0,lift,plume){const dr=this.drag&&v0<0?-1:1,v=v0*dr;if(dr!==this.dr&&this.vol>1e-4)this.release(1);this.dr=dr;const {snow,map,bin,hw}=this,a=this.tr.yaw+this.yaw,A=map.SS*map.SS,w=2*hw/N,cap=this.h*this.h*.92*(dr<0?.8:1);let got=0,F=0;
    if(lift<.16&&v>.03){const [x,z]=this.at(0),{d,c}=snow,sp=map.splat;
      snow.rect(x,z,a,hw,.21,(i,u)=>{const lawn=sp[i*4]+sp[i*4+1]+sp[i*4+2]<128,h=speck(i),f=lift+(lawn?.06:.003+.008*h*h*h);if(d[i]>f){const q=(d[i]-f)*A*(.42+.58*cl((c[i]-.15)/.5,0,1));d[i]=f;c[i]=Math.max(c[i],.7);const b=cl(((u+hw)/w)|0,0,N-1);bin[b]+=q;got+=q}})}
    // slides along an angled blade, and slumps from high to low
    const s=Math.sin(this.yaw)*dr,mv=Math.min(.9,Math.abs(v*s)*.95*dt/w),dir=s>0?1:-1;let l=0,r=0;
    if(mv>0){if(dir>0){r+=bin[N-1]*mv;for(let i=N-1;i>0;i--)bin[i]+=bin[i-1]*mv-bin[i]*mv;bin[0]-=bin[0]*mv}else{l+=bin[0]*mv;for(let i=0;i<N-1;i++)bin[i]+=bin[i+1]*mv-bin[i]*mv;bin[N-1]-=bin[N-1]*mv}}
    const k=Math.min(.24,dt*3.4*Math.min(1,Math.abs(v)*.6));for(let i=0;i<N-1;i++){const t=(bin[i]-bin[i+1])*k;bin[i]-=t;bin[i+1]+=t}
    const e=Math.min(.5,dt*Math.min(1.6,Math.abs(v)*.8));{const q=Math.max(0,bin[0]-cap*w*.16)*e,p=Math.max(0,bin[N-1]-cap*w*.16)*e;bin[0]-=q;bin[N-1]-=p;l+=q;r+=p}
    // more than the blade can hold is shoved on ahead of it
    let sum=0;for(let i=0;i<N;i++){if(bin[i]>cap*w){const q=(bin[i]-cap*w)*Math.min(1,dt*9);bin[i]-=q;const [x,z]=this.at((i+.5)*w-hw,(this.h*1.35+Math.random()*.5)*dr);snow.pile(x,z,.42,q,.9)}sum+=bin[i]}
    const cast=.22+Math.min(1.9,v*v*.022*Math.abs(s)*2),drop=(q,sd)=>{if(q<1e-7)return;this['q'+sd]=(this['q'+sd]||0)+q;if(this['q'+sd]<.0025)return;const m=this['q'+sd];this['q'+sd]=0;const [x,z]=this.at(sd*(hw+cast*(.35+Math.random()*.8)),(-.1+Math.random()*.45)*dr);snow.pile(x,z,.3+cast*.16,m,.95);if(Math.random()<.25)snow.relax(x,z,.9);
      if(plume&&v>2.2&&Math.random()<Math.min(.9,v*.07)){const [ex,ez]=this.at(sd*hw,.15),y=map.h(ex,ez)+lift+.35,c=Math.cos(a)*sd,n=-Math.sin(a)*sd,q=v*.45;plume.emit(ex,y,ez,c*q+Math.random()-.5,.6+v*.10+Math.random(),n*q+Math.random()-.5,.2+Math.random()*.3,.8+Math.random()*.7,.34,0);if(Math.random()<.35)plume.emit(ex,y+.2,ez,c*q*.7,.8+Math.random(),n*q*.7,.7+Math.random()*.6,1.6,.10,1)}};
    drop(l,-1);drop(r,1);this.vol=sum;this.out+=((l+r)/dt-this.out)*Math.min(1,dt*4);
    if(lift<.16&&v>.03){const e=(this.h*1.3+.35)*dr,[x,z]=this.at(0,e),deep=(snow.at(x,z)+snow.at(...this.at(hw*.6,e))+snow.at(...this.at(-hw*.6,e)))/3;F=900+sum*2600+got/dt*(90+150*v)+Math.max(0,deep-.45)*hw*26000}
    if((v<-.05||lift>.16)&&sum>1e-4)this.release(Math.min(1,dt*(v<-.05?14:5)));return F}
  /** leave what it was pushing on the ground */
  release(k=1){const {bin,hw}=this,w=2*hw/N;for(let i=0;i<N;i++){const q=bin[i]*k;if(q<1e-6){if(k===1)bin[i]=0;continue}bin[i]-=q;const d=this.dr||1,u=(i+.5)*w-hw;for(const [f,m] of HEAP){const [x,z]=this.at(u*(1+f*.12),(f+Math.random()*.12)*d);this.snow.pile(x,z,.45,q*m,.95)}}if(k===1||Math.random()<.3)for(let i=k===1?4:1;i--;)this.snow.relax(...this.at(0,.8*(this.dr||1)),hw+.7)}
  /** the heap riding in front of the blade */
  draw(lift){const {bin,hw,U,V,pos,mesh}=this,dz=this.dr||1;mesh.visible=this.vol>.004;if(!mesh.visible)return;const w=2*hw/N,[x,z]=this.at(0),o=this.tr.odo*2.3;mesh.position.set(x,this.map.h(x,z)+lift-.01,z);const [ax,az]=this.at(0,1),[bx,bz]=this.at(1,0),py=Math.atan2(this.map.h(x,z)-this.map.h(ax,az),1),ro=Math.atan2(this.map.h(bx,bz)-this.map.h(x,z),1);mesh.rotation.set(py,this.tr.yaw+this.yaw,ro,'YXZ');
    for(let i=0;i<U;i++){const u=i/(U-1)*N-.5,j=cl(Math.floor(u),0,N-1),f=cl(u-j,0,1),A=Math.max(0,(bin[j]*(1-f)+bin[Math.min(N-1,j+1)]*f)/w),H=Math.min(this.h*1.08,Math.sqrt(A)*.98)*(.90+.14*Math.sin(i*1.7+o)+.08*Math.sin(i*4.1-o*1.7)),R=H>1e-3?A*1.9/H+.05:.02,X=(i/(U-1)*2-1)*(hw+(i===0||i===U-1?.05:0));
      for(let k=0;k<V;k++){const t=k/(V-1),y=H*(1-t*t*(1.6-.6*t))+(k&&k<V-1?H*.07*Math.sin(k*2.3+i*2.9+o*2.1):0),q=(i*V+k)*3;pos[q]=X;pos[q+1]=Math.max(-.02,y);pos[q+2]=(t*R+.02)*dz}}
    if(this.wound!==dz){this.wound=dz;const x=mesh.geometry.index.array;for(let i=0;i<x.length;i+=3){const t=x[i];x[i]=x[i+1];x[i+1]=t}mesh.geometry.index.needsUpdate=true}mesh.geometry.attributes.position.needsUpdate=true;mesh.geometry.computeVertexNormals()}
  drop(){this.release(1);this.mesh.visible=false;this.vol=0}
}
/** the tool a truck carries. Same face as the blower, so the rest of the game can treat either one alike */
export class Blade{
  constructor(tr,snow,map,scene,plume,S=tr.S){Object.assign(this,{tr,snow,map,plume,S,kind:'blade',h:0,target:0,swing:0,swingT:0,wing:0,wingT:0,flow:0,thrown:0,hopper:0,spin:0,defl:.5,deflT:.5,chute:Math.PI,chuteT:Math.PI});const b=S.blade;this.Z=b.z;this.HW=b.hw;this.max=b.swing;this.front=new Edge(tr,snow,map,scene,{z:b.z,hw:b.hw,h:b.h});this.edges=[this.front];
    if(S.wing)this.side=new Edge(tr,snow,map,scene,{x:S.wing.x,z:S.wing.z,hw:S.wing.hw,h:.75});if(S.mold)this.side=new Edge(tr,snow,map,scene,{x:0,z:S.mold.z,hw:S.mold.hw,h:.62});if(this.side)this.edges.push(this.side);if(b.dir)this.swing=this.swingT=b.dir*b.swing*.9;if(S.mold)this.wingT=1}
  turn(d){this.swingT=cl(this.swingT+d*.55,-this.max,this.max)}
  reach(){return 0}
  get lift(){return (1-this.h)*.42}
  step(dt){const {tr,S}=this;this.h+=cl(this.target-this.h,-dt*1.5,dt*1.9);tr.tool=this.h;this.swing+=cl(this.swingT-this.swing,-dt*.62,dt*.62);this.wing+=cl(this.wingT-this.wing,-dt*.7,dt*.7);const v=tr.vs,L=this.lift;this.front.yaw=this.swing;this.front.drag=!!this.drag;let F=this.front.step(dt,v,L,this.plume);
    if(this.side){const w=S.wing||S.mold,on=this.wing>.9&&this.h>.9;this.side.yaw=S.wing?-w.yaw:(this.swing<=0?-w.yaw:w.yaw);F+=this.side.step(dt,v,on?0:.5,this.plume)*.8}
    tr.resist=F;tr.side=-Math.sin(this.swing)*F*.10;this.hopper=this.front.vol;this.flow=this.edges.reduce((s,e)=>s+e.out,0);return 0}
  draw(){this.front.draw(this.lift);this.side?.draw(0)}
  /** put away when you change vehicle */
  rest(){for(const e of this.edges)e.drop();this.target=0}
  dispose(){for(const e of this.edges){e.drop();e.mesh.removeFromParent();e.mesh.geometry.dispose()}}
}
