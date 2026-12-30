// Loads the Blender models and lays out thousands of copies cheaply: one batched mesh per material
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {material} from './materials.js';import {maybe,work} from './work.js';
export const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const PLAIN=new Set(['plow.glb']); // already squeezed another way
const fetchGLB=async f=>{if(!PLAIN.has(f))return (await work('model',f)).buffer;const r=await fetch('assets/models/'+f+'.gz');if(!r.ok)throw Error(r.status);return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()};
export const loadGLB=async f=>{try{const b=await(early[f]||fetchGLB(f));delete early[f];return (await loader.parseAsync(b,'')).scene}catch(e){console.warn(f,e.message);return null}};
/** a squeezed car from tools/pack-cars.mjs: [near parts, far parts] */
export async function loadCar(id){try{const r=await fetch('assets/models/car_'+id+'.bin.gz');if(!r.ok)return null;const b=new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),hl=b[0]|b[1]<<8|b[2]<<16,out=[[],[]];let o=4+hl;
  for(const [lod,mat,nv,ni] of JSON.parse(new TextDecoder().decode(b.subarray(4,o)))){await maybe();const p=new Float32Array(nv*3),n=new Float32Array(nv*3),ix=new Uint32Array(ni),ab=[new Float32Array(nv),new Float32Array(nv)];
    for(let c=0;c<5;c++){let v=0;for(let i=0;i<nv;i++){const u=b[o+i]|b[o+nv+i]<<8;v+=u&1?-(u+1)/2:u/2;if(c<3)p[i*3+c]=v/5000;else ab[c-3][i]=v/100}o+=nv*2}
    for(let i=0;i<nv;i++){let x=ab[0][i],y=ab[1][i];const z=1-Math.abs(x)-Math.abs(y);if(z<0){const t=x;x=(1-Math.abs(y))*(x<0?-1:1);y=(1-Math.abs(t))*(y<0?-1:1)}const l=Math.hypot(x,y,z)||1;n[i*3]=x/l;n[i*3+1]=y/l;n[i*3+2]=z/l}
    for(let i=0,top=0;i<ni;i++){const d=b[o+i]|b[o+ni+i]<<8|b[o+2*ni+i]<<16;ix[i]=d?top-d:top++}o+=ni*3;
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(n,3));g.setIndex(new THREE.BufferAttribute(ix,1));out[lod].push({mat,geo:g})}return out}catch(e){console.warn(id,e.message);return null}}
const clean=(g,flip)=>{const o=new THREE.BufferGeometry(),n=g.attributes.position.count,F=a=>{if(!(a.isInterleavedBufferAttribute||a.normalized||!(a.array instanceof Float32Array)))return a.clone();const r=new Float32Array(a.count*a.itemSize);for(let i=0;i<a.count;i++)for(let k=0;k<a.itemSize;k++)r[i*a.itemSize+k]=a.getComponent(i,k);return new THREE.BufferAttribute(r,a.itemSize)};
  o.setAttribute('position',F(g.attributes.position));if(!g.attributes.normal)g.computeVertexNormals();o.setAttribute('normal',F(g.attributes.normal));o.setAttribute('uv',g.attributes.uv?F(g.attributes.uv):new THREE.BufferAttribute(new Float32Array(n*2),2));
  let ix=g.index?Array.from(g.index.array):Array.from({length:n},(_,i)=>i);if(flip){const p=o.attributes.position,q=o.attributes.normal;for(let i=0;i<n;i++){p.setX(i,-p.getX(i));q.setX(i,-q.getX(i))}for(let i=0;i<ix.length;i+=3){const t=ix[i];ix[i]=ix[i+1];ix[i+1]=t}}
  o.setIndex(ix);return o};
/** templates: name -> [{mat, geo}] from objects called name__material */
export class Library{
  constructor(){this.t={}}
  async add(scene){if(!scene)return this;scene.updateMatrixWorld(true);const all=[];scene.traverse(o=>o.isMesh&&all.push(o));for(const o of all){await maybe();let n=o,name=null;while(n&&n!==scene){if(n.name.includes('__')){name=n.name.split('__')[0];break}if(n.parent===scene)name=n.name;n=n.parent}const g=o.geometry.clone().applyMatrix4(o.matrixWorld);(this.t[name]??=[]).push({mat:(o.material.name||'concrete').replace(/\.\d+$/,''),geo:g})}return this}
  has(n){return !!this.t[n]}
  tris(n){return (this.t[n]||[]).reduce((s,p)=>s+(p.geo.index?p.geo.index.count:p.geo.attributes.position.count)/3,0)}
}
export class Batches{
  /** items: {name, matrix, mirror, tint:{mat:Color}, hide:distance} */
  async build(lib,items,{shadowSkip=new Set()}={}){this.group=new THREE.Group();this.items=items;const mats=new Map(),geos=new Map();
    const G=(name,part,mir)=>{const k=name+'|'+part+'|'+mir;let g=geos.get(k);if(!g)geos.set(k,g=clean(lib.t[name][part].geo,mir));return g};
    for(const it of items){await maybe();it.own=this;it.parts=[];const add=(nm,lod)=>lib.t[nm].forEach((p,i)=>{const g=G(nm,i,!!it.mirror),m=mats.get(p.mat)||mats.set(p.mat,{geo:new Map(),n:0,list:[]}).get(p.mat);m.geo.set(g,0);m.list.push([it,g,lod])});if(!lib.t[it.name])continue;add(it.name,0);if(lib.t[it.name+'_lod']){it.hasLod=true;add(it.name+'_lod',1)}}
    this.count=0;for(const [name,m] of mats){let v=0,ix=0;for(const g of m.geo.keys()){v+=g.attributes.position.count;ix+=g.index.count}
      const b=new THREE.BatchedMesh(m.list.length,v,ix,material(name));b.name='batch_'+name;b.sortObjects=false;b.perObjectFrustumCulled=true;b.frustumCulled=false;b.castShadow=!shadowSkip.has(name);b.receiveShadow=true;for(const g of m.geo.keys()){await maybe();m.geo.set(g,b.addGeometry(g))}
      for(const [it,g,lod] of m.list){const id=b.addInstance(m.geo.get(g));b.setMatrixAt(id,it.matrix);const c=it.tint?.[name];if(c)b.setColorAt(id,c);it.parts.push([b,id,lod]);it.state=-1;this.count++}
      this.group.add(b)}
    for(const it of items)it.pos=new THREE.Vector3().setFromMatrixPosition(it.matrix);return this}
  /** choose detail by distance; called a few times a second */
  update(c,k=1){for(const it of this.items){if(it.gone)continue;const d=Math.hypot(it.pos.x-c.x,it.pos.z-c.z),s=d>(it.hide||1e9)*k?2:it.hasLod&&d>(it.lod||46)*k+(it.state===1?-3:3)?1:0;if(s===it.state)continue;it.state=s;for(const [b,id,l] of it.parts)b.setVisibleAt(id,s===2?false:it.hasLod?l===s:true)}}
  move(it,m){it.matrix.copy(m);for(const [b,id] of it.parts)b.setMatrixAt(id,m)}
}
const early={};/** start the big downloads straight away */
export const preload=()=>{for(const f of ['tractor','blower','houses','props'])(early[f+'.glb']=fetchGLB(f+'.glb')).catch(()=>{})};
