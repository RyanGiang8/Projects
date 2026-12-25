// Daylight: the shade trees throw, and the sun coming through them in rays. Both cost next to nothing: the shade is painted once, the rays are a few plain sheets that are not drawn at all after golden hour.
import {THREE,U,SUN,rng,smooth} from '../kit.js';
const TAU=Math.PI*2;
/* the shade of leaves, painted once from above. balls: [x,y,z,radius,density]; box: [x,z,width,depth] of the ground it covers. nap: it is painted a few milliseconds at a time, so nothing on screen waits for it */
/* near: more of the same, but only for daylight (kept in the green of the picture) */
export async function leafShade(balls,box,nap,near=[],S=1024){ const c=document.createElement('canvas'),[X,Z,WX,WZ]=box; c.width=c.height=S; const g=c.getContext('2d'),k=rng(5); g.fillStyle='#fff'; g.fillRect(0,0,S,S); g.globalCompositeOperation='multiply';
  const all=balls.length; let t0=performance.now(); for(const[i_,[x,y,z,rad,den]]of[...balls,...near].entries()){ if(performance.now()-t0>6){ await nap(); t0=performance.now() } const px=x-SUN.x/SUN.y*y,pz=z-SUN.z/SUN.y*y,u=(px-X)/WX*S,v=(pz-Z)/WZ*S,ru=rad/WX*S,rv=rad/WZ*S; if(u<-60||u>S+60||v<-60||v>S+60)continue;
    const n=Math.min(150,14+rad*rad*22)*den|0; g.fillStyle=i_<all?'rgba(0,0,0,.34)':'rgba(255,0,255,.42)'; for(let i=0;i<n;i++){const a=k()*TAU,d=Math.sqrt(k())*1.02,e=Math.max(1.1,ru*k.range(.09,.24));g.beginPath();g.ellipse(u+Math.cos(a)*d*ru,v+Math.sin(a)*d*rv,e,e*.7,k()*3,0,TAU);g.fill()} }
  const t=new THREE.CanvasTexture(c); t.flipY=false; t.anisotropy=4; return t }
/* every crown under o, as balls for leafShade */
export const crowns=o=>{ const L=[],v=new THREE.Vector3(),s=new THREE.Vector3(); o.updateMatrixWorld(true); o.traverse(m=>{ for(const b of m.userData.shadow||[]){ v.set(b.x,b.y,b.z).applyMatrix4(m.matrixWorld); L.push([v.x,v.y,v.z,b.r*s.setFromMatrixScale(m.matrixWorld).x,b.density??.8]) } }); return L };
/* rays: [x, z, width, strength] is where each one meets the ground; they all lean along the sun. y: the ground there; top: how high they start */
export function sunRays(list,{y=0,top=11,sun=SUN,near=[5,11],pale=0}={}){ const n=list.length, g=new THREE.PlaneGeometry(1,1), a=new Float32Array(n*4); list.forEach((r,i)=>a.set(r,i*4));
  const G=new THREE.InstancedBufferGeometry(); G.index=g.index; G.attributes.position=g.attributes.position; G.attributes.uv=g.attributes.uv; G.setAttribute('aR',new THREE.InstancedBufferAttribute(a,4)); G.instanceCount=n;
  const m=new THREE.Mesh(G,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{uTime:U.time,uRay:U.ray,uRayK:U.rayK,uS:{value:sun},uY:{value:new THREE.Vector2(y,top)}},
    vertexShader:`attribute vec4 aR; uniform vec3 uS,uRay; uniform vec2 uY; uniform float uTime; varying vec2 vU; varying float vA;
      void main(){ vU=uv; vec3 b=vec3(aR.x,uY.x,aR.y), p=b+uS*(uv.y*uY.y/uS.y); vec3 side=normalize(cross(uS,cameraPosition-b)); p+=side*(uv.x-.5)*aR.z*mix(1.25,.7,uv.y);
        vA=aR.w*(.74+.26*sin(uTime*.31+aR.x*1.7+aR.y))*smoothstep(${near[0].toFixed(1)},${near[1].toFixed(1)},distance(b,cameraPosition)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader:`uniform vec3 uRay; uniform float uRayK; varying vec2 vU; varying float vA; void main(){ float x=abs(vU.x-.5)*2., e=smoothstep(1.,.30,x); gl_FragColor=vec4(mix(uRay,vec3(1.),${pale.toFixed(2)}),uRayK*e*vA*smoothstep(0.,.25,vU.y)*smoothstep(1.,.60,vU.y)); }`}));
  m.name='rays'; m.frustumCulled=false; m.renderOrder=30; m.onBeforeRender=()=>{}; return m }
/* how strong the rays are at an hour: full by day, warm at golden hour, gone before sunset */
export const rayHour=t=>{ const k=smooth(.40,.24,t), w=smooth(.05,.27,t); U.ray.value.set(1,.985-.09*w,.86-.24*w); return U.rayK.value=.50*k };
