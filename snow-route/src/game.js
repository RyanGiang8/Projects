// The shift: driveways, the plaza and the city streets. How clean each one is, pay, stars, complaints, and money kept for upgrades
import {toLocal,toWorld} from './map.js';
const LOT=249;
export const JOBS={drives:{name:'Driveways',vehicle:'tractor',fit:['tractor','sierra','tundra']},plaza:{name:'Lynn Ridge Plaza',vehicle:'sierra',fit:['sierra','tundra','tractor','plow','grader']},streets:{name:'City streets',vehicle:'plow',fit:['plow','grader']}};
export const WIDE=450;
export class Game{
  constructor(map,snow,solids){Object.assign(this,{map,snow,solids});this.L=map.L;this.pay=0;this.bank=0;this.owned=[];this.callAt=45;this.time=0;this.done=0;this.events=[];this.cool={};this.mode='drives';
    const by=this.by={};for(let i=0;i<map.drive.length;i++){const v=map.drive[i];if(v)(by[v-1]??=[]).push(i)}
    this.jobs=this.L.houses.map((h,i)=>({h,i})).filter(o=>o.h.customer).map(({h,i})=>{const [mx,mz]=toWorld(h,h.gx,6),blocked=solids.near(mx,mz,12).filter(o=>o.hw!==undefined&&!o.soft);
      const parked=blocked.filter(o=>o.kind==='car'&&o.ref.house===i).map(o=>{const [a,b]=toLocal(h,o.x,o.z);return {x:a-h.gx,z:b,w:o.hw,l:o.hl}});const cells=this.open((by[i]||[]).filter(c=>{const [x,z]=this.xz(c),[lx,lz]=toLocal(h,x,z);return lz>=.95&&!parked.some(p=>Math.sign(p.x)*(lx-h.gx)>Math.abs(p.x)-p.w-1&&lz<p.z+p.l+1)}),blocked,.4);
      const [x,z]=toWorld(h,h.gx,7.5),[ex,ez]=toWorld(h,h.gx,13.5);return {kind:'drive',title:`${h.num} ${h.street}`,h,i,cells,x,z,ex,ez,eyaw:h.yaw+Math.PI/2,clear:0,first:null,state:'open',t:0,bad:0,goal:.95,rate:h.type==='F'?95:h.type==='D'||h.type==='C'?70:58,spot:this.lawn(h,parked)}});
    const P=this.L.plaza;this.plaza=[];if(P){const all=[];for(let a=-28;a<=28;a+=14)for(let b=6;b<50;b+=14)for(const o of solids.near(...toWorld(P,a,b),11))if(o.hw!==undefined&&!all.includes(o))all.push(o);const [x,z]=toWorld(P,0,24),[ex,ez]=toWorld(P,-23,43.5);this.plaza.push({kind:'plaza',title:P.name,cells:this.open(by[LOT]||[],all,.9),x,z,ex,ez,eyaw:P.yaw+Math.PI/2,clear:0,state:'open',t:0,bad:0,goal:.93,rate:280,par:900})}
    this.streets=[];for(const j of [...this.jobs,...this.plaza]){this.measure(j);j.first=j.clear}this.cur=null;this.next=0}
  xz(c){const m=this.map;return [m.x0+(c%m.nx+.5)*m.SS,m.z0+((c/m.nx|0)+.5)*m.SS]}
  open(cells,solid,gap){return solid.length?cells.filter(c=>{const [x,z]=this.xz(c);return !solid.some(o=>{const a=Math.cos(o.yaw),s=Math.sin(o.yaw),dx=x-o.x,dz=z-o.z;return Math.abs(dx*a-dz*s)<o.hw+gap&&Math.abs(dx*s+dz*a)<o.hl+gap})}):cells}
  /** the patch of front lawn where this customer wants the snow */
  lawn(h){let best=null;for(const sd of [h.mirror>0?-1:1,h.mirror>0?1:-1])for(const [lz,e] of [[7.6,3.7],[6.4,3.7],[7.6,3],[9,3.7],[5,3.7],[6.4,3],[5,3],[3.6,3.7],[7.6,4.6],[5,4.6]]){const lx=h.gx+sd*(h.dw/2+e),q={x:lx,z:lz,hw:2.1,hl:2.6};let bad=0;for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const [x,z]=toWorld(h,lx+a*q.hw/2,lz+b*q.hl/2);if(this.map.surface(x,z)!=='lawn')bad++}const [x,z]=toWorld(h,lx,lz);bad+=this.solids.near(x,z,2.2).filter(o=>!o.soft&&Math.hypot(o.x-x,o.z-z)<2.9+(o.r||0)).length*3;if(!best||bad<best.bad)best={bad,...q}}
    const [x,z]=toWorld(h,best.x,best.z);return best.bad>7?null:{x,z,yaw:h.yaw,hw:best.hw,hl:best.hl}}
  heap(q){let v=0;const {map,snow}=this,c=Math.cos(q.yaw),s=Math.sin(q.yaw),S=map.SS*2;for(let a=-q.hw;a<q.hw;a+=S)for(let b=-q.hl;b<q.hl;b+=S)v+=snow.at(q.x+a*c+b*s,q.z-a*s+b*c);return v*S*S}
  get list(){return this.mode==='plaza'?this.plaza:this.mode==='streets'?this.streets:this.jobs}
  /** what counts as cleared: a dusting that fell while you worked does not */
  line(j){return .035+(j.fell||0)}
  measure(j){const d=this.snow.d,l=this.line(j),q=j.todo||j.cells;let n=0;for(const c of q)if(d[c]<l)n++;j.raw=q.length?n/q.length:1;j.clear=Math.min(1,j.raw/(j.todo?.93:j.goal||.95))}
  /** choose what kind of work to do. The streets get a fresh overnight fall the first time */
  setMode(m){this.mode=m;this.cur=null;this.next=0;if(m==='streets'&&!this.streets.length)this.makeStreets()}
  makeStreets(){const {map,snow}=this,id=new Uint8Array(map.nx*map.nz),names=Object.entries(this.L.roads);names.forEach(([nm,pl],k)=>{const cells=[];let len=0;for(let i=1;i<pl.length;i++){const [ax,az]=pl[i-1],[bx,bz]=pl[i],l=Math.hypot(bx-ax,bz-az);len+=l;if(l<.01)continue;const mx=(ax+bx)/2,mz=(az+bz)/2;if(Math.abs(mx)>map.W/2-6||Math.abs(mz)>map.D/2-6)continue;snow.rect(mx,mz,Math.atan2(bx-ax,bz-az),this.L.roadHalf-.35,l/2+.3,(c,u)=>{if(id[c]||map.splat[c*4]<200)return;id[c]=k+1;cells.push(c)})}
      const hs=n=>((n*2654435761)>>>0)/4294967296;for(const c of cells){snow.d[c]=Math.max(snow.d[c],.055+.022*hs(c>>3)+.01*hs(c));snow.c[c]=.05}const m=pl[Math.floor(pl.length/2)],s=pl.findIndex(p=>Math.abs(p[0])<map.W/2-12&&Math.abs(p[1])<map.D/2-12),a=pl[s],b=pl[s+1],yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
      this.streets.push({kind:'street',title:nm,pl,k:k+1,cells,x:m[0],z:m[1],ex:a[0]-Math.cos(yaw)*1.9,ez:a[1]+Math.sin(yaw)*1.9,eyaw:yaw,clear:0,state:'open',t:0,bad:0,goal:.9,rate:Math.round(len*.62/5)*5,par:len*1.1+60})});this.road=id;for(const j of this.streets){this.measure(j);j.first=j.clear}}
  say(t,k=''){this.events.push({t,k})}
  update(dt,tr,bl,now,fell=0){this.at=tr;this.time+=dt;if(fell)for(const j of this.list)if(j.state==='work')j.fell+=fell;if((this.ck=(this.ck||0)+dt)>1){this.ck=0;this.calls()}if(this.off){this.cur=null;return}const list=this.list;let best=null,bd=1e9;for(const j of list){j.dist=j.kind==='street'?this.along(j,tr):Math.hypot(j.x-tr.x,j.z-tr.z);if(j.state!=='done'&&j.dist<bd){bd=j.dist;best=j}}
    const [wx,wz]=tr.pt(0,bl.Z),here=this.under(wx,wz);if(here&&here.state!=='done'&&(this.cur!==here||here.state==='open')){this.cur=here;if(here.state==='open'){here.state='work';here.fell=0;if(here.spot)here.had=this.heap(here.spot)}}if(!this.cur||this.cur.state==='done'||!list.includes(this.cur)||(!here&&this.cur.dist>26))this.cur=best;
    const j=this.cur;if(!j)return;if(j.state==='work'&&j.dist<(j.kind==='drive'?24:60))j.t+=dt;if(now>this.next){this.next=now+(j.cells.length>6e4?.8:.4);this.measure(j);if(j.state==='work'&&j.clear>=(j.kind==='drive'?.96:.995))this.finish(j)}}
  under(x,z){const c=this.map.cell(x,z);if(c<0)return null;if(this.mode==='streets'){const k=this.road?.[c];return k?this.streets[k-1]:null}const d=this.map.drive[c]-1;return this.list.find(j=>j.kind==='plaza'?d===LOT:j.i===d)||null}
  /** is this point on the driveway, or on the street right behind it? */
  near(j,x,z){const [a,b]=toLocal(j.h,x,z);return Math.abs(a-j.h.gx)<j.h.dw/2+1.2&&b>-1&&b<15.5}
  /** the nearest job still to do */
  next1(){const t=this.at||{x:0,z:0};return this.list.filter(j=>j.state!=='done').sort((a,b)=>Math.hypot(a.x-t.x,a.z-t.z)-Math.hypot(b.x-t.x,b.z-t.z))[0]}
  /** where a vehicle waits to begin: a plow points at the garage, the tractor waits on the street */
  start(j,id){if(j.kind!=='drive')return {x:j.ex,z:j.ez,yaw:j.eyaw};if(id==='tractor'){const [x,z]=toWorld(j.h,j.h.gx,13.4);return {x,z,yaw:j.h.yaw}}const [x,z]=toWorld(j.h,j.h.gx,18.6);return {x,z,yaw:j.h.yaw+Math.PI}}
  along(j,tr){let b=1e9;for(const p of j.pl)b=Math.min(b,Math.hypot(p[0]-tr.x,p[1]-tr.z));return b}
  earn(n){this.pay+=n;this.bank+=n}
  finish(j){j.state='done';j.todo=null;j.visits=(j.visits||0)+1;if(j.kind==='drive'&&j.visits===1)this.done++;j.par??=45+j.cells.length*this.map.SS**2*1.6;const again=j.visits>1;j.stars=Math.max(1,3-(j.bad>1?1:0)-(j.bad>5?1:0)-(j.t>j.par?1:0));j.tip=j.stars===3?Math.round(j.rate*.2):0;j.heap=0;
    if(j.spot&&!again){j.heap=j.threw>.3?Math.min(1,(j.lawned||0)/j.threw/.75):Math.min(1,Math.max(0,this.heap(j.spot)-j.had)/(j.cells.length*this.map.SS**2*.035));j.bonus=Math.round(15*j.heap)}else j.bonus=0;j.paid=Math.round((again?j.rate*.35:j.rate)+(again?0:j.tip))+j.bonus;this.earn(j.paid);this.finished=j;this.cur=null}
  /** snow has come back onto a finished job: a small paid return visit */
  recall(j,why){const d=this.snow.d,todo=j.cells.filter(c=>d[c]>=.035);if(todo.length<60)return false;Object.assign(j,{state:'open',t:0,bad:0,par:100,fell:0,todo});this.measure(j);this.callAt=this.time+45;this.say(`${j.title}: ${why}`);return true}
  /** the city plow went past x,z */
  ridge(x,z){for(const j of this.jobs)if(Math.hypot(j.x-x,j.z-z)<11)j.pass=this.time+5}
  /** finished driveways that need another visit. Two at most, and not all at once */
  calls(){if(this.time<this.callAt||this.mode!=='drives'||this.jobs.filter(j=>j.visits&&j.state!=='done').length>1)return;const d=this.snow.d;for(const j of this.jobs)if(j.state==='done'&&j.pass&&this.time>j.pass){j.pass=0;if(this.recall(j,'the city plow left a ridge.'))return}
    const l=this.jobs.filter(j=>j.state==='done'),j=l[Math.random()*l.length|0];if(!j)return;let n=0;for(const c of j.cells)if(d[c]>=.05)n++;if(n>j.cells.length*.55)this.recall(j,'it has snowed in again.')}
  /** money kept for upgrades from shift to shift */
  buyWide(){if(this.owned.includes('wide')||this.bank<WIDE)return false;this.bank-=WIDE;this.owned.push('wide');return true}
  /** what is left to clear, in half-metre patches, for the marker */
  missed(){const j=this.cur;if(!j||j.state!=='work'||j.clear<(j.todo?0:.78))return [];const {map}=this,d=this.snow.d,l=this.line(j),m=new Map();for(const c of j.todo||j.cells)if(d[c]>=l){const i=c%map.nx>>2,k=(c/map.nx|0)>>2,q=k*4096+i;m.set(q,(m.get(q)||0)+1)}const o=[];for(const [q,n] of m)if(n>2)o.push([map.x0+((q%4096)*4+2)*map.SS,map.z0+((q/4096|0)*4+2)*map.SS]);return o}
  save(){return {v:3,pay:this.pay,done:this.jobs.filter(j=>j.visits).map(j=>[j.i,j.paid,j.stars])}}
  load(s){if(s?.v!==3)return;for(const [i,p,n] of s.done||[]){const j=this.jobs.find(j=>j.i===i);if(!j)continue;j.state='done';j.visits=1;j.paid=p;j.stars=n;j.clear=1;this.done++;let a=1e9,b=1e9,e=0,f=0;for(const c of j.cells){this.snow.d[c]=Math.min(this.snow.d[c],.004);const x=c%this.map.nx,z=c/this.map.nx|0;a=Math.min(a,x);e=Math.max(e,x);b=Math.min(b,z);f=Math.max(f,z)}this.snow.mark(a,b,e,f)}this.pay=s.pay||0}
  /** the one thing to do next */
  step(tr,bl,rear,auto){const j=this.cur;if(!tr.run)return {t:'Start the engine',k:'I',warn:true};if(!j)return {t:'All clear'};const pc=Math.floor(j.clear*100);if(tr.pto&&bl.flow>.3&&tr.rpm<1650)return {t:'Too much snow. Ease off.',warn:true};
    if(j.state!=='work'&&j.dist>(j.kind==='plaza'?34:15))return !auto&&tr.pto&&Math.abs(tr.vs)>2?{t:'Turn the PTO off to go faster',k:'P'}:{t:`Drive to the orange dot, ${Math.round(j.dist)}\u00a0m`};
    if(bl.kind==='blade'){if(j.kind==='drive'&&bl.drag){const f=toLocal(j.h,...tr.pt(0,bl.Z))[1];if(auto?tr.dir>0&&f>1.7:!bl.want)return f>1.6?{t:`Drive up to the garage, ${Math.max(0,f-.7).toFixed(1)}\u00a0m`,k:'W'}:{t:'Lower the blade',k:'F'};return !auto&&tr.dir>0&&f>1.6?{t:'Drive in for the next strip',k:'W'}:{t:`Back out and pull the snow, ${pc}% clear`,k:'S'}}if(!bl.want&&!auto)return {t:'Lower the blade',k:'F'};if(j.kind==='drive'&&j.clear<.02)return {t:'Turn in to face the garage'};if(j.kind==='street')return bl.swingT>-.15?{t:'Angle the blade to the right',k:'E'}:{t:`Follow the street, ${pc}% clear`};if(bl.hopper>bl.S.blade.cap*.62)return {t:j.kind==='plaza'?'Push it to the edge of the lot':'Push it onto the lawn'};return {t:j.kind==='plaza'?'Drive across the lot to push the snow off':'Keep pushing'}}
    if(j.kind!=='drive')return auto?{t:'Drive across the snow'}:bl.target&&tr.pto?{t:`Pull forward, ${pc}% clear`,k:'W'}:bl.target?{t:'Turn on the PTO',k:'P'}:{t:'Lower the blower',k:'F'};
    const [,bz]=toLocal(j.h,...tr.pt(0,-1.9)),face=Math.cos(tr.yaw-j.h.yaw),in_=this.map.drive[Math.max(0,this.map.cell(...tr.pt(0,-1.6)))]-1===j.i;
    if(face<.5)return {t:'Back in towards the garage',k:'S'};if(auto&&in_&&(bl.target||rear<1.3||bz<2.4))return {t:'Pull forward to clear a strip',k:'W'};if(auto)return {t:rear<9?`Back up to the garage, ${rear.toFixed(1)}\u00a0m`:j.clear>.12?'Back up beside the strip you cleared':'Back up to the garage',k:'S'};if(bl.target&&!tr.pto)return {t:'Turn on the PTO',k:'P'};if(bl.target&&tr.pto)return in_?{t:`Pull forward, ${pc}% clear`,k:'W'}:{t:'Lift the blower and back in again',k:'F'};
    if(in_&&(rear<1.3||bz<2.4))return {t:'Lower the blower',k:'F'};return {t:rear<9?`Back up to the garage, ${rear.toFixed(1)}\u00a0m`:'Back up to the garage',k:'S'}}
  complain(k,t,cost){const n=performance.now();if(n<(this.cool[k]||0))return false;this.cool[k]=n+6000;this.earn(-cost);const j=this.cur;if(j)j.bad+=1.5;this.say(cost?`${t} −$${cost}`:t,'bad');return true}
  /** where a clump of snow came down */
  landed(p,o){const J=this.cur;if(J?.state==='work'&&J.kind==='drive'){J.threw=(J.threw||0)+p.vol;if(!o&&this.map.surface(p.x,p.z)==='lawn')J.lawned=(J.lawned||0)+p.vol}if(o?.kind==='car'){this.onCar=(this.onCar||0)+p.vol;if(this.onCar<.06)return;this.onCar=0;return this.complain('car','Snow on a parked car.',5)}if(o?.kind==='house')return this.complain('house','Snow against the building.',5);const c=this.map.cell(p.x,p.z);if(c<0)return;const d=this.map.drive[c]-1;if(d===LOT)return;if(d>=0){const j=this.jobs.find(j=>j.i===d);if(!j)return this.complain('nd','That driveway is not yours to fill.',3);if(j.state==='done'){j.redo=(j.redo||0)+p.vol;if(j.redo>.5){j.redo=0;this.complain('redo','Snow back on a finished driveway.',5)}}}else if(this.map.splat[c*4]>127){this.slush=(this.slush||0)+p.vol;if(this.slush>4){this.slush=0;this.complain('road','Too much snow on the street. Aim for the lawn.',5)}}}
  hit(o,v){if(o.kind==='own')return;if(v<.8)return;const n={house:['You hit the building.',80],car:['You hit a parked car.',120],plow:['You hit the city plow.',120],fence:['You hit a fence.',25]}[o.kind]||['Watch out.',o.soft?2:10],k=Math.max(0,Math.min(1,(v-.6)/2.4));return this.complain(o.kind,n[0],Math.round((8+(n[1]-8)*k)/2)*2)}
}
