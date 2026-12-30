// One shader for asphalt, pavers, lawn and the snow on top, on camera-following tiles that read the live snow grid
import * as THREE from 'three';
import {attribute,positionGeometry,texture,vec2,vec3,vec4,float,mix,smoothstep,clamp,positionWorld,cameraPosition,normalize,varying,length,max,min,floor,fract,step} from 'three/tsl';
import {U,set,hash2,toView,grain,still,tex} from './env.js';
const T=16;
function tileGeo(n){const p=[],ix=[],s=T/n,w=n+3;for(let k=-1;k<=n+1;k++)for(let i=-1;i<=n+1;i++){const e=i<0||k<0||i>n||k>n;p.push(Math.min(n,Math.max(0,i))*s,e?1:0,Math.min(n,Math.max(0,k))*s)}
  for(let k=0;k<w-1;k++)for(let i=0;i<w-1;i++){const a=k*w+i,b=a+1,c=a+w,d=c+1;if((i+k)&1)ix.push(a,c,b,b,c,d);else ix.push(a,c,d,a,d,b)}
  const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);return g}
const px=async(n,S)=>{const b=await createImageBitmap(await(await fetch(`assets/tex/${n}.webp`)).blob(),{resizeWidth:S,resizeHeight:S,resizeQuality:'high'}),c=new OffscreenCanvas(S,S).getContext('2d',{willReadFrequently:true});c.drawImage(b,0,0);return c.getImageData(0,0,S,S).data};
/** asphalt, driveway and paver scans packed into two array textures (colour+roughness, normal), as GPUs limit how many a shader may read */
export async function hardSurfaces(S=1024){const N=['asphalt_02','clean_asphalt','stone_tile_wall'],col=new Uint8Array(S*S*12),nor=new Uint8Array(S*S*12);
  await Promise.all(N.map(async(n,l)=>{const [d,k,a]=await Promise.all([px(n+'_d',S),px(n+'_n',S),px(n+'_arm',S)]),o=S*S*4*l;for(let i=0;i<S*S*4;i+=4){col[o+i]=d[i];col[o+i+1]=d[i+1];col[o+i+2]=d[i+2];col[o+i+3]=a[i+1];nor[o+i]=k[i];nor[o+i+1]=255-k[i+1];nor[o+i+2]=a[i];nor[o+i+3]=255}}));
  return [col,nor].map((d,i)=>{const t=new THREE.DataArrayTexture(d,S,S,3);t.format=THREE.RGBAFormat;t.colorSpace=i?THREE.NoColorSpace:THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t})}
export class Ground{
  constructor(map,snow,[hc,hn]){const {W,D,x0,z0,HS,SS,hx,hz,nx,nz}=map;this.map=map;
    const hg=new Uint16Array(map.H.length);for(let i=0;i<hg.length;i++)hg[i]=THREE.DataUtils.toHalfFloat(map.H[i]);
    const gt=new THREE.DataTexture(hg,hx,hz,THREE.RedFormat,THREE.HalfFloatType);gt.magFilter=gt.minFilter=THREE.LinearFilter;gt.needsUpdate=true;
    // normals of the bare ground, from full-precision heights so wet asphalt reflects cleanly
    const nm=new Uint16Array(hx*hz*2);for(let k=0;k<hz;k++)for(let i=0;i<hx;i++){const a=k*hx+Math.max(0,i-1),b=k*hx+Math.min(hx-1,i+1),c=Math.max(0,k-1)*hx+i,d=Math.min(hz-1,k+1)*hx+i,o=(k*hx+i)*2;nm[o]=THREE.DataUtils.toHalfFloat((map.H[a]-map.H[b])/(2*HS));nm[o+1]=THREE.DataUtils.toHalfFloat((map.H[c]-map.H[d])/(2*HS))}
    const nt=new THREE.DataTexture(nm,hx,hz,THREE.RGFormat,THREE.HalfFloatType);nt.magFilter=nt.minFilter=THREE.LinearFilter;nt.needsUpdate=true;
    const st=new THREE.DataTexture(map.splat,nx,nz,THREE.RGBAFormat,THREE.UnsignedByteType);st.magFilter=st.minFilter=THREE.LinearFilter;st.needsUpdate=true;
    const o=vec2(x0,z0),sz=vec2(W,D),suv=p=>p.sub(o).div(sz),guv=p=>p.sub(o).div(HS).add(.5).div(vec2(hx,hz));
    const tile=attribute('tile','vec2'),lp=positionGeometry,p=vec2(lp.x.add(tile.x),lp.z.add(tile.y));
    const m=this.mat=new THREE.MeshStandardNodeMaterial();
    const dv=texture(snow.tex,suv(p)).level(0).r;
    m.positionNode=vec3(p.x,texture(gt,guv(p)).level(0).r.add(dv).add(U.fresh).sub(lp.y.mul(.6)),p.y);
    const w=positionWorld.xz,q=suv(w),e=SS/1,S=c=>texture(snow.tex,c).level(0),s=S(q),ex=vec2(e/W,0),ez=vec2(0,e/D),sp=texture(st,q).level(0);
    const dist=length(positionWorld.sub(cameraPosition)),near=smoothstep(60,8,dist);
    // --- snow
    const sn=set('snow_02'),fine=texture(sn.n,w.mul(.62)).xy.mul(2).sub(1),mid=texture(sn.n,w.mul(.11).add(.37)).xy.mul(2).sub(1),micro=texture(sn.n,w.mul(2.7)).xy.mul(2).sub(1);
    const churn=clamp(s.g,0,1),track=smoothstep(1.5,2,s.g),depth=s.r.add(U.fresh.mul(grain(w,.9).mul(1.2).add(.4)));
    const gx=S(q.sub(ex)).r.sub(S(q.add(ex)).r).div(2*e),gz=S(q.sub(ez)).r.sub(S(q.add(ez)).r).div(2*e),gn=texture(nt,guv(w)).xy;
    const lumps=grain(w,3.1).sub(.5),amt=mix(float(.32),float(.95),churn).mul(mix(1,.45,track));
    const slope=vec2(gx,gz).clamp(-2.2,2.2).add(fine.mul(amt)).add(mid.mul(.28)).add(micro.mul(churn.mul(.75).add(.16)).mul(near));
    // single crystals: sparse flat facets that catch the sun
    const cell=floor(w.mul(210)),r1=hash2(cell),r2=hash2(cell.add(17.3)),glint=step(.982,r1).mul(smoothstep(11,1.5,dist)).mul(churn.oneMinus().mul(.6).add(.4));
    const nSnow=normalize(vec3(gn.x.add(slope.x).add(r2.sub(.5).mul(glint).mul(1.5)),1,gn.y.add(slope.y).add(hash2(cell.add(5.1)).sub(.5).mul(glint).mul(1.5))));
    const dirt=sp.r.mul(.75).add(sp.g.mul(.12)).mul(churn).mul(grain(w,.23).mul(.7).add(.4));
    let cS=mix(vec3(.90,.925,.95),vec3(.84,.865,.895),churn.mul(.6).add(lumps.mul(churn).mul(.35)));cS=mix(cS,vec3(.52,.50,.47),dirt.mul(.55));cS=mix(cS,cS.mul(vec3(.86,.89,.93)),track.mul(.6));
    const rS=mix(mix(float(.78),float(.88),churn),float(.52),track.mul(.7)).sub(glint.mul(.62));
    // --- hard surfaces
    const Lc=(i,u)=>texture(hc,u).depth(i),Ln=(i,u)=>texture(hn,u).depth(i),wa=w.mul(.27),wb=w.mul(.5),wc=w.mul(.62);
    const pav=smoothstep(.5,.9,min(sp.g,sp.b)),road=sp.r,conc=clamp(sp.b.sub(pav),0,1);
    const breakup=grain(w,.045).mul(.6).add(grain(w,.21).mul(.4));
    const a0=Lc(0,wa),b0=Lc(1,wb),c0=Lc(2,wc),pc=max(conc,pav);let cH=mix(b0.rgb.mul(1.15),a0.rgb.mul(.8),road);cH=mix(cH,c0.rgb.mul(.62),pc);cH=cH.mul(breakup.mul(.7).add(.62));
    let rH=mix(mix(b0.a,a0.a,road),c0.a,pc);
    const nH=mix(mix(Ln(1,wb).xy,Ln(0,wa).xy,road),Ln(2,wc).xy,pc).mul(2).sub(1);
    const pool=smoothstep(.42,.66,grain(w,.083)),wet=clamp(U.wet.mul(pool.mul(.75).add(.42)).sub(conc.mul(.25)),0,1);
    cH=cH.mul(mix(float(1),float(.42),wet));rH=mix(rH.mul(.95),float(.085),wet.mul(wet));
    const grass=mix(vec3(.10,.095,.05),vec3(.17,.15,.085),grain(w,1.3)),hard=clamp(sp.r.add(sp.g).add(sp.b),0,1);
    const cG=mix(grass,cH,hard),rG=mix(float(.95),rH,hard),ns=nH.mul(mix(float(1.1),float(.16),wet.mul(pool)));
    const nG=normalize(vec3(gn.x.add(ns.x),1,gn.y.add(ns.y)));
    const cov=smoothstep(.0035,.017,depth.add(grain(w,1.7).sub(.5).mul(.011)).add(micro.x.mul(.0015)));
    m.colorNode=mix(cG,cS,cov);m.roughnessNode=clamp(mix(rG,rS,cov),.06,1);m.metalnessNode=float(0);m.normalNode=toView(normalize(mix(nG,nSnow,cov)));
    // light scattered inside the snow keeps carved walls from going black
    m.emissiveNode=cS.mul(U.skyAmb).mul(cov).mul(smoothstep(.25,1.6,length(vec2(gx,gz)))).mul(.10);
    still(m);
    this.lod=[128,64,16,8].map((n,i)=>{const g=tileGeo(n);const max=432,a=new THREE.InstancedBufferAttribute(new Float32Array(max*2),2);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute('tile',a);g.instanceCount=0;const me=new THREE.Mesh(g,m);me.frustumCulled=false;me.receiveShadow=true;me.castShadow=i<2;me.name='ground'+i;return me});
    this.group=new THREE.Group();this.group.add(...this.lod);this.tiles=[];for(let k=0;k<D/T;k++)for(let i=0;i<W/T;i++){const x=x0+i*T,z=z0+k*T;this.tiles.push({x,z,s:new THREE.Sphere(new THREE.Vector3(x+T/2,map.h(x+T/2,z+T/2),z+T/2),12.2)})}
    this.f=new THREE.Frustum();this.m4=new THREE.Matrix4();this.near=1}
  update(cam){this.f.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),cam.coordinateSystem);const n=[0,0,0,0],c=cam.position,R=this.near;
    for(const t of this.tiles){const dx=Math.max(t.x-c.x,0,c.x-t.x-T),dz=Math.max(t.z-c.z,0,c.z-t.z-T),d=Math.hypot(dx,dz,Math.max(0,c.y-t.s.center.y-4));if(d>42&&!this.f.intersectsSphere(t.s))continue;const l=d<9*R?0:d<26*R?1:d<85?2:3,a=this.lod[l].geometry.attributes.tile;a.array[n[l]*2]=t.x;a.array[n[l]*2+1]=t.z;n[l]++}
    this.lod.forEach((m,l)=>{m.geometry.instanceCount=n[l];m.visible=n[l]>0;m.geometry.attributes.tile.needsUpdate=true})}
}
