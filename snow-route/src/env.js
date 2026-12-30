// Shared shader inputs that weather and time of day drive
import * as THREE from 'three';
import {uniform,texture,vec2,vec3,vec4,float,Fn,positionWorld,cameraPosition,cameraViewMatrix,fract,sin,dot,floor,mix,smoothstep,clamp,normalWorldGeometry,mrt,cameraProjectionMatrix,time,exp,normalize,max,pow,positionView} from 'three/tsl';
export const U={sunDir:uniform(new THREE.Vector3(.4,.35,.8)),sunColor:uniform(new THREE.Color(1,.9,.75)),sunI:uniform(3),fogColor:uniform(new THREE.Color(.7,.78,.9)),fogSun:uniform(new THREE.Color(1,.9,.7)),fogD:uniform(.0004),fogH:uniform(.01),
  fresh:uniform(0),wet:uniform(.7),lamps:uniform(0),windows:uniform(.2),xmas:uniform(1),snowing:uniform(0),wind:uniform(new THREE.Vector2(1.5,.4)),prevVP:uniform(new THREE.Matrix4()),curVP:uniform(new THREE.Matrix4()),carSnow:uniform(.6),
  skyAmb:uniform(new THREE.Color(.5,.6,.8)),aLights:uniform(0)};
const pending=[];/** resolves when every texture asked for so far has arrived */
export const texturesReady=()=>Promise.all(pending);
/** photo textures, decoded away from the page */
export const tex=(n,srgb=false)=>{const t=new THREE.Texture();t.flipY=false;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
  pending.push(fetch(`assets/tex/${n}.webp`).then(r=>r.blob()).then(b=>createImageBitmap(b,{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'})).then(b=>{t.image=b;t.needsUpdate=true}).catch(()=>console.warn('texture',n)));return t};
const cache={};export const set=n=>cache[n]??={d:tex(n+'_d',true),n:tex(n+'_n'),arm:tex(n+'_arm')};
export const hash2=Fn(([p])=>fract(sin(dot(p,vec2(127.1,311.7))).mul(43758.5453)));
/** normal in world space to the view space that normalNode wants */
export const toView=n=>cameraViewMatrix.mul(vec4(n,0)).xyz.normalize();
/** soft shared noise, 0..1, from the snow height scan */
export const noiseTex=tex('snow_02_h');
export const grain=(p,s)=>texture(noiseTex,p.mul(s)).r;
/** screen motion of things that never move: cheaper and right for batched meshes */
const p2=v=>v.xy.div(v.w);
export const staticVelocity=()=>p2(U.curVP.mul(vec4(positionWorld,1))).sub(p2(U.prevVP.mul(vec4(positionWorld,1)))).mul(1);
export const still=m=>{m.mrtNode=mrt({velocity:vec4(staticVelocity(),0,1)});return m};
/** see-through things that must not mark the shading buffers behind them */
export const ghost=m=>{m.mrtNode=mrt({velocity:vec4(0),normal:vec4(0),mr:vec4(0),diffuseColor:vec4(0)});return m};
