// The shift: 24 customers, how clean each driveway is, pay, stars and complaints
import {toLocal,toWorld} from './map.js';
export class Game{
  constructor(map,snow,solids){Object.assign(this,{map,snow,solids});this.L=map.L;this.pay=0;this.time=0;this.done=0;this.events=[];this.cool={};
    const by={};for(let i=0;i<map.drive.length;i++){const v=map.drive[i];if(v)(by[v-1]??=[]).push(i)}
    this.jobs=this.L.houses.map((h,i)=>({h,i})).filter(o=>o.h.customer).map(({h,i})=>{const blocked=[];const [mx,mz]=toWorld(h,h.gx,6);for(const o of solids.near(mx,mz,12))if(o.hw!==undefined&&!o.soft)blocked.push(o);
      const parked=blocked.filter(o=>o.kind==='car'&&o.ref.house===i).map(o=>{const [a,b]=toLocal(h,o.x,o.z);return {x:a-h.gx,z:b,w:o.hw,l:o.hl}});const cells=(by[i]||[]).filter(c=>{const x=map.x0+(c%map.nx+.5)*map.SS,z=map.z0+((c/map.nx|0)+.5)*map.SS;const [lx,lz]=toLocal(h,x,z);if(lz<.95)return false;if(parked.some(p=>Math.sign(p.x)*(lx-h.gx)>Math.abs(p.x)-p.w-1&&lz<p.z+p.l+1))return false;return !blocked.some(o=>{const a=Math.cos(o.yaw),s=Math.sin(o.yaw),dx=x-o.x,dz=z-o.z;return Math.abs(dx*a-dz*s)<o.hw+.4&&Math.abs(dx*s+dz*a)<o.hl+.4})});
      const [x,z]=toWorld(h,h.gx,7.5),[ex,ez]=toWorld(h,h.gx,13.5);return {h,i,cells,x,z,ex,ez,clear:0,first:null,state:'open',t:0,bad:0,rate:h.type==='F'?95:h.type==='D'||h.type==='C'?70:58}});
    for(const j of this.jobs){this.measure(j);j.first=j.clear}this.cur=null;this.next=0}
  measure(j){const d=this.snow.d;let n=0;for(const c of j.cells)if(d[c]<.035)n++;j.raw=j.cells.length?n/j.cells.length:1;j.clear=Math.min(1,j.raw/.95)}
  say(t,k=''){this.events.push({t,k})}
  update(dt,tr,bl,now){this.time+=dt;let best=null,bd=1e9;for(const j of this.jobs){j.dist=Math.hypot(j.x-tr.x,j.z-tr.z);if(j.state!=='done'&&j.dist<bd){bd=j.dist;best=j}}
    const on=this.map.drive[Math.max(0,this.map.cell(...tr.pt(0,-1.6)))]-1,here=this.jobs.find(j=>j.i===on&&j.state!=='done');if(here&&(this.cur!==here||here.state==='open')){this.cur=here;if(here.state==='open')here.state='work'}if(!this.cur||this.cur.state==='done'||(!here&&this.cur.dist>26))this.cur=best;
    const j=this.cur;if(!j)return;if(j.state==='work'&&j.dist<24)j.t+=dt;if(now>this.next){this.next=now+.4;this.measure(j);if(j.state==='work'&&j.clear>=.96)this.finish(j)}}
  finish(j){j.state='done';this.done++;j.par=45+j.cells.length*this.map.SS**2*1.6;j.stars=Math.max(1,3-(j.bad>1?1:0)-(j.bad>5?1:0)-(j.t>j.par?1:0));j.tip=j.stars===3?Math.round(j.rate*.2):0;j.paid=j.rate+j.tip;this.pay+=j.paid;this.finished=j;this.cur=null}
  /** what is left to clear, in half-metre patches, for the marker */
  missed(){const j=this.cur;if(!j||j.state!=='work'||j.clear<.78)return [];const {map}=this,d=this.snow.d,m=new Map();for(const c of j.cells)if(d[c]>=.035){const i=c%map.nx>>2,k=(c/map.nx|0)>>2,q=k*4096+i;m.set(q,(m.get(q)||0)+1)}const o=[];for(const [q,n] of m)if(n>2)o.push([map.x0+((q%4096)*4+2)*map.SS,map.z0+((q/4096|0)*4+2)*map.SS]);return o}
  save(){return {pay:this.pay,done:this.jobs.filter(j=>j.state==='done').map(j=>[j.i,j.paid,j.stars])}}
  load(s){for(const [i,p,n] of s?.done||[]){const j=this.jobs.find(j=>j.i===i);if(!j)continue;j.state='done';j.paid=p;j.stars=n;j.clear=1;this.done++;let a=1e9,b=1e9,e=0,f=0;for(const c of j.cells){this.snow.d[c]=Math.min(this.snow.d[c],.004);const x=c%this.map.nx,z=c/this.map.nx|0;a=Math.min(a,x);e=Math.max(e,x);b=Math.min(b,z);f=Math.max(f,z)}this.snow.mark(a,b,e,f)}this.pay=s?.pay||0}
  /** the one thing to do next */
  step(tr,bl,rear){const j=this.cur;if(!tr.run)return {t:'Start the engine',k:'I',warn:true};if(!j)return {t:'Shift over'};if(tr.pto&&bl.flow>.3&&tr.rpm<1650)return {t:'Too much snow. Ease off.',warn:true};
    if(j.state!=='work'&&j.dist>15)return tr.pto&&Math.abs(tr.vs)>2?{t:'Turn the PTO off to go faster',k:'P'}:{t:`Drive to the orange dot, ${Math.round(j.dist)} m`};
    const [,bz]=toLocal(j.h,...tr.pt(0,-1.9)),face=Math.cos(tr.yaw-j.h.yaw),in_=this.map.drive[Math.max(0,this.map.cell(...tr.pt(0,-1.6)))]-1===j.i,pc=Math.floor(j.clear*100);
    if(face<.5)return {t:'Back in towards the garage'};if(bl.target&&!tr.pto)return {t:'Turn on the PTO',k:'P'};if(bl.target&&tr.pto)return in_?{t:`Pull forward, ${pc}% clear`,k:'W'}:{t:'Lift the blower and back in again',k:'F'};
    if(in_&&(rear<1.3||bz<2.4))return {t:'Lower the blower',k:'F'};return {t:rear<9?`Back up to the garage, ${rear.toFixed(1)} m`:'Back up to the garage',k:'S'}}
  complain(k,t,cost){const n=performance.now();if(n<(this.cool[k]||0))return false;this.cool[k]=n+6000;this.pay-=cost;const j=this.cur;if(j)j.bad+=1.5;this.say(cost?`${t} −$${cost}`:t,'bad');return true}
  /** where a clump of snow came down */
  landed(p,o){if(o?.kind==='car')return this.complain('car','Snow on a parked car.',5);if(o?.kind==='house')return this.complain('house','Snow against the house.',5);const c=this.map.cell(p.x,p.z);if(c<0)return;const d=this.map.drive[c]-1;if(d>=0){const j=this.jobs.find(j=>j.i===d);if(!j)return this.complain('nd','That driveway is not yours to fill.',3);if(j.state==='done'){j.redo=(j.redo||0)+p.vol;if(j.redo>.5){j.redo=0;this.complain('redo','Snow back on a finished driveway.',5)}}}else if(this.map.splat[c*4]>127){this.road=(this.road||0)+p.vol;if(this.road>4){this.road=0;this.complain('road','Too much snow on the street. Aim for the lawn.',5)}}}
  hit(o,v){if(o.kind==='picket')return this.complain('picket'+o.x,'Driveway stake knocked over.',4);if(v<.35)return;const n={house:['You hit the house.',80],car:['You hit a parked car.',120],fence:['You hit a fence.',25]}[o.kind]||['Watch out.',o.soft?2:10],k=Math.max(0,Math.min(1,(v-.6)/2.4));if(v<.6)n[0]=n[0].replace('hit','touched');return this.complain(o.kind,n[0],Math.round((8+(n[1]-8)*k)/2)*2)}
}
