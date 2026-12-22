/* The gallery's own stop: the line in front of the platform and the yellow train that takes you home (parts/train.js). */
import { THREE, SUN } from '../kit.js'; import { Geo, rect } from '../parts/village.js'; import { createTrain, CAR, IN2, stepIn } from '../parts/train.js';
export const GAPZ=.20; const PI=Math.PI;
export function createStop({q,PLAT}){ const G=new THREE.Group(), hi=q>.7, z0=PLAT.z+GAPZ+CAR.Z, X=hi?70:46, g=new Geo(41), y=CAR.RAIL; G.name='stop';
  g.sweep([[-X,y-.16,0],[0,y-.16,0],[X,y-.16,0]],{pts:[[-1.5,-.3],[-1.25,.05],[1.25,.05],[1.5,-.3]]},{mat:'plaster',tone:.2,cap:false}); for(let x=-X;x<X;x+=.75)g.box(x,y-.095,0,.26,.12,2.3,{mat:'plaster',tone:-.6,bev:hi?.015:0});
  for(const e of[-1,1]){ g.sweep([[-X,y-.045,e*.74],[0,y-.045,e*.74],[X,y-.045,e*.74]],rect(.075,.09,0),{mat:'steel',tone:-.6,cap:false}); g.sweep([[-X,y+.004,e*.74],[0,y+.004,e*.74],[X,y+.004,e*.74]],rect(.062,.02,0),{mat:'steel',tone:1,cap:false}) }
  const line=g.finish({name:'line',cell:.3,reach:3,ao:.6,ground:-9,map:512}); line.position.z=z0; G.add(line); let train=null;
  const call=()=>{ if(!train){ train=createTrain(q,{name:"Ryan's Portfolio"}); train.o.rotation.y=PI; train.o.position.z=z0; { const sun=SUN.clone(); sun.x*=-1; sun.z*=-1; train.o.traverse(o=>{ const m=o.material; if(m?.uniforms?.uSun){ m.userData.sun=sun; m.uniforms.uSun={value:sun} } }) } /* it stands with its back to the sun here, so it brings its own */ train.o.visible=false; G.add(train.o) } return train };
  /* the train's own space and the hall's. p: a place to stand and look */
  const inTrain=p=>({x:-p.x,y:p.y,z:z0-p.z,yaw:p.yaw-PI,pitch:p.pitch}), inHall=p=>({x:-p.x,y:p.y,z:z0-p.z,yaw:p.yaw+PI,pitch:p.pitch});
  return { o:G, z0, call, inTrain, inHall, get train(){return train} } }
export { CAR, IN2, stepIn };
