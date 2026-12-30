// Which machine you are in: swapping work vehicles, and getting into the cars parked along the street
import * as THREE from 'three';
import {SPECS,carSpec} from './vehicles.js';import {Blade} from './blade.js';import {CARS} from './cars.js';
const TINT={sierra:new THREE.Color(.72,.72,.70),tundra:new THREE.Color(.16,.008,.010)},M4=(x,y,z,yaw)=>new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw),new THREE.Vector3(1,1,1)),NONE=new THREE.Matrix4().makeScale(1e-4,1e-4,1e-4);
/** a car has nothing to clear snow with */
const bare=tr=>({kind:'none',h:0,target:0,want:false,swing:0,swingT:0,chute:Math.PI,chuteT:Math.PI,defl:.5,deflT:.5,flow:0,hopper:0,spin:0,thrown:0,lift:.4,HW:.9,Z:0,turn(){},reach:()=>0,step(){tr.tool=0;tr.resist=tr.side=0;return 0}});
export class Garage{
  constructor(a,blower){Object.assign(this,a);this.tools={tractor:blower};this.id='tractor';this.car=null;this.left=[];blower.kind='blower'}
  get spec(){return SPECS[this.id]}
  /** fetch a machine and get its shaders ready. Harmless to call early */
  async ready(id){if(this.rig.bodies[id])return true;this.wait??={};return this.wait[id]??=(async()=>{const ok=await this.rig.add(SPECS[id],TINT[id]);if(ok){const g=this.rig.bodies[id].g;g.position.set(0,-60,0);g.visible=true;this.rig.fresh(id);await this.aside(g);g.visible=this.id===id}delete this.wait[id];return ok})()}
  /** change work vehicle, on the same spot or at `at` {x,z,yaw} */
  async take(id,at){if(this.busy)return false;this.busy=true;try{if(!this.rig.bodies[id]){this.quiet||this.hud.toast(`Fetching the ${SPECS[id].name}`);if(!await this.ready(id)){this.hud.toast('That vehicle could not be loaded.','bad');return false}}
      if(this.car)this.leave();const {tr,rig}=this,p=at||{x:tr.x,z:tr.z,yaw:tr.yaw};if(id!==this.id){this.tools[this.id].rest?.();rig.bodies[this.id].g.visible=false;this.id=id;tr.use(SPECS[id]);this.tools[id]??=new Blade(tr,this.snow,this.map,this.scene,this.plume,SPECS[id]);this.tool(this.tools[id]);rig.use(id)}
      tr.place(p.x,p.z,p.yaw);tr.run=true;tr.park=false;tr.dir=1;tr.rpm=tr.S.idle;return true}finally{this.busy=false}}
  /** the nearest parked car you could walk to */
  near(r=9){const {tr}=this,c=[Math.sin(tr.yaw)*tr.WB/2,Math.cos(tr.yaw)*tr.WB/2];let b=null,bd=r;for(const o of this.solids.near(tr.x+c[0],tr.z+c[1],r))if(o.kind==='car'&&o.item){const d=Math.hypot(o.x-tr.x-c[0],o.z-tr.z-c[1]);if(d<bd){bd=d;b=o}}return b}
  name(o){return CARS[o.item.name]?.[0]||'car'}
  async enter(o){if(this.busy||this.car||!o?.item?.own)return false;this.busy=true;try{const {tr,rig,world}=this,it=o.item,id=it.name,parts=world.lib.t[id],[nm,L,w]=CARS[id],key='car:'+id+':'+(it.n??=Math.random().toString(36).slice(2)),m=rig.addCar(id,key,parts,it.tint?.car_paint);if(!m)return false;
      const g=rig.bodies[key].g;g.position.set(0,-60,0);await this.aside(g);
      this.back={id:this.id,x:tr.x,z:tr.z,yaw:tr.yaw};this.tools[this.id].rest?.();for(const b of tr.S.boxes){const [x,z]=tr.pt(b.x||0,b.z);this.left.push(this.solids.add({x,z,yaw:tr.yaw,hw:b.hw,hl:b.hl,top:tr.y+2.5,kind:'own'}))}
      o.gone=true;it.own.move(it,NONE);const S=carSpec(id,nm,L,w,m);this.car={o,it,key,m,S};tr.use(S);this.tool(this.none??=bare(tr));rig.use(key);tr.place(o.x+Math.sin(o.yaw)*m.zr,o.z+Math.cos(o.yaw)*m.zr,o.yaw);tr.run=true;tr.starting=true;tr.rpm=0;tr.dir=1;tr.park=false;return true}finally{this.busy=false}}
  /** build its shaders out of the scene, so the running picture never waits for them */
  async aside(g){const at=g.parent;at.remove(g);try{await this.compile(g)}finally{at.add(g)}}
  /** leave the car where it is and go back to work */
  leave(){const c=this.car;if(!c)return;const {tr,rig,world,solids,map}=this,x=tr.x-Math.sin(tr.yaw)*c.m.zr,z=tr.z-Math.cos(tr.yaw)*c.m.zr,m=M4(x,map.h(x,z)+.01,z,tr.yaw);c.it.own.move(c.it,m);c.it.pos.setFromMatrixPosition(m);c.it.state=-1;const n=solids.add({...c.o,x,z,yaw:tr.yaw,top:map.h(x,z)+c.m.H,gone:false,item:c.it});world.moved(c.it,m);rig.drop(c.key);this.car=null;for(const o of this.left)o.gone=true;this.left=[];
    const b=this.back;tr.use(SPECS[b.id]);this.tool(this.tools[b.id]);rig.use(b.id);tr.place(b.x,b.z,b.yaw);tr.run=true;tr.rpm=tr.S.idle;tr.dir=1;return n}
}
