/* The hill you turn past on your way from the pond to the station: old stone steps under vermilion gates, lanterns, cherry trees, a pagoda on top.
   Laid out in the pond's own metres (you stand about x 0, z 16..42; the hill rises toward -x). It is made with the station, after the page has opened, and never seen from the pond's usual view. */
import { THREE, rng, lerp, smooth, groundY } from '../kit.js';
import { Geo, mat4, stoneLantern, torii, pagoda } from './village.js';
import * as F from './trees.js'; import { verge } from './trackside.js';
const TAU=Math.PI*2;
export async function createHillside({q=1,nap=async()=>{}}){ const G=new THREE.Group(), r=rng(83), lo=Math.min(q,.6), hi=q>.7; G.name='hillside';
  const put=(o,x,z,s=1,ry=r()*TAU,dy=-.1)=>{ o.position.set(x,groundY(x,z)+dy,z); o.scale.multiplyScalar(s); o.rotation.y=ry; G.add(o); return o };
  /* the way up */
  const way=new THREE.CatmullRomCurve3([[-12.6,14.6],[-16.4,16.2],[-20.6,15.0],[-24.2,12.4],[-28,11.4],[-31.6,11.4]].map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal'), L=way.getLength(), at=s=>{ const u=Math.min(1,s/L), p=way.getPointAt(u), t=way.getTangentAt(u); return {x:p.x,z:p.z,a:Math.atan2(-t.z,t.x)} };
  { const g=new Geo(61); for(let s=0;s<L;s+=.56){ const p=at(s), w=r.range(1.5,1.85), y=groundY(p.x,p.z); g.at(mat4(p.x+r.range(-.05,.05),y,p.z+r.range(-.05,.05),p.a+r.range(-.05,.05)),()=>{ g.box(0,.03,0,.50,.26,w,{mat:'stone',bev:hi?.035:.02,tone:.5,jit:1.8}); if(r()<.30)g.box(r.range(-.1,.1),.02,(r()<.5?-1:1)*(w/2+r.range(.16,.30)),r.range(.25,.45),r.range(.2,.42),r.range(.22,.40),{mat:'stone',bev:.05,jit:2}) }) }
    // the terrace the pagoda stands on, its wall toward the valley
    const X=-35.6, Z=10.6, y=groundY(X,Z); g.box(X,y-.55,Z,5.4,1.7,5.4,{mat:'stone',bev:.06,tone:.2}); g.box(X,y+.34,Z,5.8,.16,5.8,{mat:'stone',bev:.03,tone:.8}); G.add(g.finish({name:'hill-steps',cell:.3,reach:3,ao:.7,map:hi?1024:512})); await nap();
    const t=pagoda(lo); t.position.set(X,y+.30,Z); t.scale.setScalar(.84); t.rotation.y=.5; G.add(t); await nap() }
  for(const[s,k]of[[1.6,1.30],[7.6,1.22],[9.6,1.22],[11.6,1.22],[17.8,1.26]]){ const p=at(s); put(torii(lo),p.x,p.z,k,p.a+Math.PI/2,-.12) } await nap();
  for(const[s,e]of[[3.6,1],[5.2,-1],[13.6,1],[15.8,-1]]){ const p=at(s); put(stoneLantern(lo),p.x+Math.sin(p.a)*1.35*e,p.z+Math.cos(p.a)*1.35*e,.95,r()*TAU,-.05) } await nap();
  /* trees: cherries beside the steps, a dark wood along the ridge so the hill does not end in a bare line */
  for(const[x,z,s,ry]of[[-20.0,8.6,.90,1.1],[-27.4,20.6,1.0,3.7],[-27.4,5.4,1.0,.4],[-39.4,16.4,1.1,5.1],[-38.4,3.6,1.05,2.3]])put(F.sakura(lo),x,z,s,ry); await nap();
  for(const[x,z,s,k]of[[-26.4,23.9,1.05,1],[-34.6,19.8,1.0,2],[-32.6,.8,1.0,3],[-22.6,1.6,.9,4]])put(F.roundTree(k,lo),x,z,s); await nap();
  for(const[x,z,s]of[[-45.6,14.2,1.0],[-46.4,4.2,1.15],[-43.6,1.2,1.0],[-46.8,-3.4,1.2],[-42.6,17.8,.9],[-46.2,20.4,1.1],[-41.2,-5.4,1.05]])put(F.cedar(1+(Math.abs(x*3)|0)%4,lo),x,z,s); await nap();
  /* azaleas along the foot and at the turns of the steps */
  for(const[x,z,k,s]of[[-14.2,12.4,'azalea',1.0],[-15.8,18.8,'azalea',.9],[-18.4,12.2,'green',1.0],[-19.6,17.8,'green',.95],[-22.6,12.0,'azalea',1.15],[-24.8,15.0,'azalea',1.1],[-27.4,13.4,'green',1.1],[-28.2,8.4,'azalea',1.2],[-31.0,8.6,'green',1.2],[-31.4,13.8,'azalea',1.2],[-32.0,7.2,'azalea',1.25],[-33.0,15.0,'green',1.15],[-13.4,20.4,'green',1.0],[-22.8,23.6,'green',1.2],[-19.6,23.4,'azalea',1.1],[-11.2,17.8,'azalea',.85]])put(F.bush(1+(Math.abs(x*7)|0)%4,k,lo),x,z,s); await nap();
  /* grass and small flowers at the foot, where the lawn was bare */
  G.add(verge({n:hi?1500:560,x0:-22,x1:3,band:[11.6,24],y:groundY,seed:23,tall:.95})); await nap();
  return G }
