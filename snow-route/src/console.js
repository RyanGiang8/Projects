// Pop-out controls: the tractor's own levers, switches, radio and blower, lit like a product shot and shown in a panel.
// Every model has a real, invisible HTML control on top of it, so mouse, touch, keyboard and screen readers all work.
import * as THREE from 'three';
const clamp=(v,a,b)=>v<a?a:v>b?b:v,el=(t,c)=>{const e=document.createElement(t);if(c)e.className=c;return e};
export const aim=v=>Math.abs(v-180)<14?'Behind':v<180?`Left ${v}°`:`Right ${360-v}°`;
const MOVING=['steering_wheel','lever_hitch','lever_chute','lever_deflector','lever_throttle','pto_knob','radio_knob_vol','radio_knob_tune'],PARTS=['chute','chute_deflector','fan','auger'];
class View{ // one small picture of part of the machine, in its own canvas
  constructor(scene,pos,at,fov){this.scene=scene;this.fov=fov;this.cam=new THREE.PerspectiveCamera(fov,1,.05,30);this.cam.position.set(...pos);this.cam.lookAt(...at);this.cam.updateMatrixWorld();this.box=el('div','view');this.canvas=el('canvas');this.canvas.setAttribute('aria-hidden','true');this.box.append(this.canvas);this.target=new THREE.CanvasTarget(this.canvas);this.ctl=[];this.w=0}
  fit(){const w=this.box.clientWidth,h=this.box.clientHeight;if(!w||!h)return false;if(w!==this.w||h!==this.h){this.w=w;this.h=h;this.target.setPixelRatio(Math.min(2,devicePixelRatio+.5));this.target.setSize(w,h,false);this.cam.aspect=w/h;this.cam.fov=this.wide&&w/h>1.1?this.wide:this.fov;this.cam.updateProjectionMatrix();this.place()}return true}
  /** put each HTML control over its model */
  place(){const v=new THREE.Vector3(),b=new THREE.Box3();for(const c of this.ctl){b.setFromObject(c.node);let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<8;i++){v.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).project(this.cam);const x=(v.x*.5+.5)*this.w,y=(.5-v.y*.5)*this.h;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
      const p=c.pad??4,cx=(x0+x1)/2,cy=(y0+y1)/2,w=Math.max(44,x1-x0+p*2),h=Math.max(44,y1-y0+p*2);Object.assign(c.el.style,{left:cx-w/2+'px',top:cy-h/2+'px',width:w+'px',height:h+'px'});c.btm=cy+h/2;c.top=cy-h/2}const row=this.ctl.filter(c=>/throttle|hitch|deflector/.test(c.el.dataset.n)),y=Math.max(...row.map(c=>c.btm));for(const c of row)c.el.firstChild.style.top=y-c.top+3+'px';
    for(const c of this.ctl)if(/chute|pto/.test(c.el.dataset.n)){const t=c.el.firstChild,r=c.el.offsetLeft+c.el.offsetWidth-7+t.offsetWidth;t.style.marginLeft=Math.min(0,this.w-6-r)+'px'}}
  draw(r){const was=r.getCanvasTarget();r.setCanvasTarget(this.target);if(this.fit())r.render(this.scene,this.cam);r.setCanvasTarget(was)}
}
export class Console{
  constructor(renderer,rig,api){Object.assign(this,{renderer,rig,api});this.next=0;this.open=null;
    // a small studio: soft boxes for reflections, one warm key, one cool fill
    const room=new THREE.Scene(),soft=(c,i,w,h,x,y,z)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);room.add(m)};room.background=new THREE.Color(0x39444c);soft(0xfff0dc,9,5,3,2,6,-3);soft(0xcfe2f2,4,3,5,-6,2,2);soft(0xffffff,2.4,6,1,0,3,6);
    const pm=new THREE.PMREMGenerator(renderer),env=pm.fromScene(room,.03).texture;
    const studio=()=>{const s=new THREE.Scene();s.background=new THREE.Color(0x10171d);s.environment=env;s.environmentIntensity=.95;const k=new THREE.DirectionalLight(0xffe6c6,2.5),f=new THREE.DirectionalLight(0xbcd2e6,.9);k.position.set(1.4,3.6,-1);f.position.set(-2,2.5,2);s.add(k,f);return s};
    const cab=studio(),out=studio();this.c={};this.b={};const grab=(root,names,to)=>root.traverse(o=>{if(names.includes(o.name)||/^(btn_|radio_btn_)/.test(o.name))to[o.name]??=o;o.frustumCulled=false});
    const inside=rig.n.interior.clone(true);cab.add(inside);grab(inside,MOVING.concat('screen_radio'),this.c);inside.updateMatrixWorld(true);
    this.blow=rig.b.clone(true);this.blow.position.copy(rig.n.hitch.position);this.blow.rotation.set(0,0,0);out.add(this.blow);grab(this.blow,PARTS,this.b);out.updateMatrixWorld(true);
    this.levers=new View(cab,[-.42,2.04,.03],[-.42,1.585,.47],29);this.blower=new View(out,[2.7,3.0,-5.6],[.1,1.50,-1.7],30);
    // square on to the radio's face, whichever way it is tilted
    {const vol=this.c.radio_knob_vol.getWorldPosition(new THREE.Vector3()),r=this.c.radio_knob_tune.getWorldPosition(new THREE.Vector3()).sub(vol),m=vol.clone().addScaledVector(r,.5);r.normalize();const eye=rig.n.eye.position.clone().sub(m),n=eye.clone().addScaledVector(r,-eye.dot(r)).normalize(),p=m.clone().addScaledVector(n,.5);this.radio=new View(cab,[p.x,p.y,p.z],[m.x,m.y,m.z],11.5);this.radio.cam.up.crossVectors(n,r);this.radio.cam.lookAt(m);this.radio.cam.updateMatrixWorld();const l=new THREE.PointLight(0xfff0dc,.55,1.2,2);l.position.copy(m).addScaledVector(n,.34).addScaledVector(this.radio.cam.up,.16);cab.add(l)}
    this.levers.wide=23;this.info=el('div','aim');this.blower.box.append(this.info);
    const {act,use}=api,tap=(n,label,keys,on,pad)=>this.button(this.levers,n,label,keys,on,()=>use(n),pad);
    tap('btn_lights','Lights','L',s=>s.ctl.lights,1);tap('btn_beacon','Beacon','B',s=>s.ctl.beacon,1);tap('btn_wiper','Wiper','N',s=>s.ctl.wiper,1);tap('btn_heat','Heater','',s=>!!s.ctl.heat,1);
    this.slider('lever_throttle','Throttle','',0,100,5,s=>Math.round(s.tr.hand*100),(v,s)=>s.tr.hand=v/100,(dx,dy,s)=>s.tr.hand=clamp(s.tr.hand-dy*.008,0,1),v=>v+'%');
    this.button(this.levers,'lever_hitch','Blower','F',s=>!!s.bl.target,()=>act('blower'),5,(dy,s)=>{if(Math.abs(dy)>16){const t=dy>0?1:0;if(s.bl.target!==t)act('blower');return true}});
    this.slider('lever_deflector','Distance','R T',0,100,5,s=>Math.round(s.bl.deflT*100),(v,s)=>s.bl.deflT=v/100,(dx,dy,s)=>s.bl.deflT=clamp(s.bl.deflT-dy*.0075,0,1),(v,s)=>`${Math.round(s.bl.reach())} m`);
    this.slider('lever_chute','Chute','Q E',25,335,5,s=>Math.round(s.bl.chuteT*57.3),(v,s)=>s.bl.turn(v/57.3-s.bl.chuteT),(dx,dy,s)=>s.bl.turn(dx*.015),v=>aim(v));
    tap('pto_knob','PTO','P',s=>s.tr.pto,2);
    for(const [n,l] of [['radio_btn_power','Power'],...[1,2,3,4,5,6].map(i=>['radio_btn_'+i,'Station '+i]),['radio_btn_src','Source'],['radio_knob_vol','Volume'],['radio_knob_tune','Next station']])if(this.c[n])this.button(this.radio,n,l,'',s=>n==='radio_btn_power'&&s.radio.on,()=>use(n),0,n==='radio_knob_vol'?(dy,s,dx)=>{s.radio.volume(clamp(s.radio.vol+(dx*.004-dy*.004)*.25,0,1));return false}:null)}
  base(view,name,label,keys,pad){const e=el('div','ctl');e.dataset.n=name;e.innerHTML=`<span class="tag">${label}</span>`;e.title=keys?`${label} (${keys})`:label;const c={el:e,node:this.c[name],pad};view.ctl.push(c);view.box.append(e);return c}
  button(view,name,label,keys,on,go,pad,flick){const c=this.base(view,name,label,keys,pad),b=el('button');b.type='button';b.setAttribute('aria-label',label);c.el.append(b);c.sync=s=>{const v=on(s);b.setAttribute('aria-pressed',v);c.el.classList.toggle('on',v)};let p=null,done=false;
    b.onpointerdown=e=>{p={y:e.clientY,x:e.clientX,lx:e.clientX,ly:e.clientY};done=false;if(flick)b.setPointerCapture(e.pointerId);c.el.classList.add('hold')};b.onpointermove=e=>{if(!p||!flick||done)return;const lin=name==='radio_knob_vol';if(Math.hypot(e.clientX-p.x,e.clientY-p.y)>5)p.moved=true;if(flick(lin?e.clientY-p.ly:e.clientY-p.y,this.api.state(),e.clientX-p.lx))done=true;p.lx=e.clientX;p.ly=e.clientY};b.onpointerup=b.onpointercancel=()=>{if(p?.moved&&name==='radio_knob_vol')done=true;p=null;c.el.classList.remove('hold')};
    b.onclick=e=>{if(done){done=false;return}go();if(e.detail)b.blur()}}
  slider(name,label,keys,min,max,step,get,set,drag,text){const c=this.base(this.levers,name,label,keys,5),i=el('input'),v=el('output');i.type='range';Object.assign(i,{min,max,step});i.setAttribute('aria-label',label);c.el.append(i,v);let p=null;c.sync=s=>{const n=get(s),t=text(n,s);if(document.activeElement!==i||p)i.value=n;i.setAttribute('aria-valuetext',t);if(v.textContent!==t)v.textContent=t};
    i.oninput=()=>{if(!p)set(+i.value,this.api.state())};i.onpointerdown=e=>{e.preventDefault();p={x:e.clientX,y:e.clientY};i.setPointerCapture(e.pointerId);c.el.classList.add('hold')};i.onpointermove=e=>{if(!p)return;drag(e.clientX-p.x,e.clientY-p.y,this.api.state());p={x:e.clientX,y:e.clientY}};i.onpointerup=i.onpointercancel=()=>{p=null;c.el.classList.remove('hold');i.blur()}}
  /** build shaders while the title is still up */
  warm(){const host=el('div');host.style.cssText='position:fixed;left:-900px;top:0;width:360px;height:360px';document.body.append(host);for(const v of [this.levers,this.blower,this.radio]){v.box.style.cssText='width:360px;height:300px';host.append(v.box);v.draw(this.renderer);v.box.style.cssText='';v.w=0;v.box.remove()}host.remove()}
  update(now,which,s){if(!which||now<this.next)return;this.next=now+1/32;const n=this.rig.bodies.tractor.n;
    for(const k of MOVING)if(this.c[k]&&n[k]){this.c[k].quaternion.copy(n[k].quaternion);this.c[k].position.copy(n[k].position)}for(const k of PARTS)if(this.b[k]&&n[k])this.b[k].quaternion.copy(n[k].quaternion);this.blow.position.y=n.hitch.position.y+this.rig.b.position.y*.8;
    for(const v of which==='radio'?[this.radio]:[this.blower,this.levers]){if(!v.box.isConnected)continue;if(v===this.blower){const t=`${aim(Math.round(s.bl.chuteT*57.3))}, ${Math.round(s.bl.reach())} m`;if(this.info.textContent!==t)this.info.textContent=t}for(const c of v.ctl)c.sync(s);v.draw(this.renderer)}}
}
