// Everything low to the ground: terrain, path, grass, rocks, flowers, lilies, fence.
import { given } from './ahead.js'; import { THREE, PAL, U, GLSL, uniforms, rng, clamp, lerp, smooth, noise, fbm, groundY, shore, painted, merge, tinted } from '../kit.js';

const col = c => new THREE.Color(c), TAU = Math.PI*2;
// ---------------------------------------------------------------- path
const spline = pts => { const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],0,p[1])),false,'centripetal'); return c.getSpacedPoints(Math.ceil(c.getLength()/.3)).map(p=>[p.x,p.z]) };
export const PATH = {
  main:   spline([[8.2,21],[9.6,16],[11.2,11],[12.2,5.5],[11.9,.5],[10.6,-3.6],[8.4,-6.7],[7.2,-8.6],[8.6,-10.8],[11,-12.9],[13,-15]]),
  bridge: spline([[5.6,-8],[7.2,-8.3]]),
  branch: spline([[-5.6,-8],[-8,-8.6],[-10.4,-10.8],[-11.8,-14.5],[-14.2,-19.5],[-19,-24.5],[-25,-29],[-30,-37]]),
};
const PTS=[...PATH.main.map(p=>[...p,.92]),...PATH.bridge.map(p=>[...p,1]),...PATH.branch.map((p,i,a)=>[...p,lerp(.74,.08,smooth(.45,1,i/a.length))])];   // x, z, half width
const pathDist=(x,z)=>{let m=9;for(const p of PTS){const d=Math.hypot(x-p[0],z-p[1])/p[2];if(d<m)m=d}return m};     // 1 = edge of the path
export const pathAt=(x,z)=>1-smooth(.72,1.2,pathDist(x,z));

// keep-clear zones: bridge landings and cottages
const HOUSES=[[13.5,-16,2.6],[19,-24,2.6]];
const clearOf=(x,z,pad=0)=>{ if(Math.abs(z+8)<1.5+pad&&Math.abs(x)<7.4+pad)return false; for(const h of HOUSES)if(Math.hypot(x-h[0],z-h[1])<h[2]+pad)return false; return true };

// ---------------------------------------------------------------- shoreline samples (pond by angle, then the stream banks)
const edgeOnRay=(cx,cz,dx,dz,a,b)=>{for(let i=0;i<22;i++){const m=(a+b)/2;shore(cx+dx*m,cz+dz*m)<0?a=m:b=m}return a};
let SHORE; export function shoreline(){ if(SHORE)return SHORE; const pond=[],stream=[];
  for(let d=0;d<360;d++){const a=d*Math.PI/180,dx=Math.cos(a),dz=Math.sin(a); if(Math.abs(dx)<.45&&dz<0)continue; const r=edgeOnRay(0,1.5,dx,dz,1,15); pond.push({deg:d,x:dx*r,z:1.5+dz*r,nx:dx,nz:dz})}
  for(let z=-9.8;z>-42;z-=.35)for(const s of[-1,1]){const cx=Math.sin((z+8)*.085)*6*smooth(-8,-22,z),r=edgeOnRay(cx,z,s,0,.3,7);stream.push({side:s,x:cx+s*r,z,nx:s,nz:0})}
  return SHORE={pond,stream,at:d=>{d=((d%360)+360)%360;let b=pond[0],m=1e9;for(const p of pond){const e=Math.min(Math.abs(p.deg-d),360-Math.abs(p.deg-d));if(e<m){m=e;b=p}}return b}} }

// ---------------------------------------------------------------- rock layout (shared by rocks(), the shadow bake and grass culling)
let LAYOUT; export function layout(){ if(LAYOUT)return LAYOUT; const S=shoreline(),r=rng(41),out=[],slabs=[];
  const put=(x,z,w,h,o={})=>{ if(!clearOf(x,z,w*.55)||(!o.path&&pathDist(x,z)<1.1+w*.5))return; const g=groundY(x,z);
    out.push({x,z,g,y:o.top??Math.max(g,-.3)+h*(o.sink??.1),w,h,d:w*r.range(.72,1.02),rot:r()*TAU,seed:(r()*1e6)|0,moss:o.moss??r.range(0,.9),tint:r.range(.93,1.06),warm:r()}) };
  // [angle on the pond edge, size, offset outward]. Uneven by design: big anchor, companions, crumbs, then a gap for plants.
  for(const [deg,sz,off] of [[128,1.25,.35],[151,.8,.15],[166,1.05,.3],[197,1.35,.35],[219,.9,.2],[236,.62,.1],[306,.7,.1],[321,1.15,.3],[343,.85,.1],[2,1.2,.35],[27,1.0,.25],[50,1.1,.4],[73,.55,.1],[100,.6,.12]]){
    const p=S.at(deg), front=deg>58&&deg<112, tx=-p.nz,tz=p.nx, k=front?.75:1;
    put(p.x+p.nx*off,p.z+p.nz*off,sz*k*1.08,sz*k*r.range(.5,.68),{moss:r.range(.3,1)});
    let a=sz*.95,b=-sz*.9; const n=2+(r()*2|0);
    for(let i=0;i<n;i++){const w=sz*k*r.range(.42,.68),s=i%2?a:b; put(p.x+tx*s+p.nx*r.range(-.35,.25),p.z+tz*s+p.nz*r.range(-.35,.25),w,w*r.range(.55,.82)); i%2?a+=w*1.35:b-=w*1.35}
    for(let i=0;i<7;i++){const w=r.range(.1,.26),s=r.range(b-.5,a+.5),o=r.range(-.75,.35);put(p.x+tx*s+p.nx*o,p.z+tz*s+p.nz*o,w,w*r.range(.45,.75),{moss:0,sink:.05})}
  }
  // standing in the water: [angle, distance in from the edge, size]
  for(const [deg,i,w] of [[203,1.0,.7],[210,1.15,.34],[10,1.0,.62],[17,1.2,.3],[118,.9,.46],[317,1.05,.5],[186,.8,.3],[70,.8,.36]]){const p=S.at(deg);put(p.x-p.nx*i,p.z-p.nz*i,w,w*(deg>60&&deg<125?.62:.9),{top:-.12,moss:.1})}
  // stream banks, getting sparser
  for(const p of S.stream){ if(r()>.34*smooth(-44,-10,p.z)+.05)continue; const w=r.range(.28,.95),o=r.range(-.2,.3); put(p.x+p.nx*o,p.z,w,w*r.range(.5,.8)); if(r()<.6)put(p.x+p.nx*(o+r.range(-.5,.6)),p.z+r.range(-.8,.8),w*.4,w*.3) }
  // meadow strays, half buried
  for(const [x,z,w] of [[-13.2,-2.6,1.1],[-12.2,-3.1,.45],[-17.5,-9,.8],[14.6,-7.8,1],[15.5,-7.2,.4],[-19,-19,1.3],[-17.7,-19.4,.6],[9.8,-22,1.2],[8.7,-22.4,.5],[23,-15,1.2],[-9.5,-22,.7],[-26,-13,1.4],[-7.4,10.9,.55]]) put(x,z,w,w*.62,{moss:.9,sink:-.02});
  // stepping stones along the path
  const walk=(pts,a,b,st)=>{let k=0;for(let i=a;i<b;i+=st){const p=pts[Math.min(pts.length-1,Math.round(i+r.range(-.5,.5)))],n=pts[Math.min(pts.length-1,Math.round(i)+1)],dx=n[0]-p[0],dz=n[1]-p[1],l=Math.hypot(dx,dz)||1,o=(k++%2?1:-1)*r.range(.08,.26),w=r.range(.33,.5);
    const x=p[0]-dz/l*o,z=p[1]+dx/l*o; slabs.push({x,z,g:groundY(x,z),y:groundY(x,z)+.005,w,h:.17,d:w*r.range(.72,.95),rot:Math.atan2(-dx,dz)+Math.PI/2+r.range(-.3,.3),seed:(r()*1e6)|0,moss:0,tint:r.range(1,1.08),warm:.8,slab:1})}};
  const M=PATH.main.length; walk(PATH.main,M*.42,M*.735,3.1); walk(PATH.main,M*.8,M-5,3.4); walk(PATH.branch,6,34,3.3);
  return LAYOUT={rocks:out,slabs} }

// ---------------------------------------------------------------- baked field: R shore distance, G path distance, B rock/contact shadow
const FW=480,FH=440,FX=-48,FZ=-64,CX=96/FW,CZ=88/FH; let FIELD;
export function fieldData(){ const sh=new Float32Array(FW*FH),pa=new Float32Array(FW*FH).fill(9),oc=new Float32Array(FW*FH),bl=new Float32Array(FW*FH);
  // the exact shoreline is only needed near it; far cells use a coarse grid
  const cs=8,cw=FW/cs+1,chh=FH/cs+1,co=new Float32Array(cw*chh); for(let j=0;j<chh;j++)for(let i=0;i<cw;i++)co[j*cw+i]=shore(FX+(i*cs+.5)*CX,FZ+(j*cs+.5)*CZ);
  for(let j=0;j<FH;j++)for(let i=0;i<FW;i++){const u=i/cs,v=j/cs,a=u|0,b=v|0,f=u-a,g=v-b,k=b*cw+a;let s=lerp(lerp(co[k],co[k+1],f),lerp(co[k+cw],co[k+cw+1],f),g); if(Math.abs(s)<2.2)s=shore(FX+(i+.5)*CX,FZ+(j+.5)*CZ); sh[j*FW+i]=s}
  const splat=(x,z,R,fn)=>{const i0=Math.max(0,((x-R-FX)/CX)|0),i1=Math.min(FW-1,((x+R-FX)/CX)|0),j0=Math.max(0,((z-R-FZ)/CZ)|0),j1=Math.min(FH-1,((z+R-FZ)/CZ)|0);for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)fn(j*FW+i,FX+(i+.5)*CX-x,FZ+(j+.5)*CZ-z)};
  for(const p of PTS)splat(p[0],p[1],2.4,(k,dx,dz)=>{const d=Math.hypot(dx,dz)/p[2];if(d<pa[k])pa[k]=d});
  const L=layout(); for(const o of [...L.rocks,...L.slabs]){ const len=o.slab?.12:o.h*.75; // shadow falls away from the sun: right and back
    splat(o.x,o.z,o.w*.85,(k,dx,dz)=>{const d=Math.hypot(dx,dz)/(o.w*.55);bl[k]=Math.max(bl[k],1-smooth(.75,1.15,d))});
    for(let t=0;t<=1;t+=.34)splat(o.x+.5*t*len,o.z-.3*t*len,o.w*.95+.25,(k,dx,dz)=>{const d=Math.hypot(dx,dz)/(o.w*.56*(1-.25*t)+.08);oc[k]=Math.max(oc[k],1-smooth(.8,1.3,d))}) }
  const a=new Uint16Array(FW*FH*4),H=THREE.DataUtils.toHalfFloat; for(let i=0;i<FW*FH;i++){a[i*4]=H(sh[i]);a[i*4+1]=H(pa[i]);a[i*4+2]=H(oc[i]);a[i*4+3]=15360}
  return {a,sh,pa,bl} }
function field(){ if(FIELD)return FIELD; const {a,sh,pa,bl}=given('field',fieldData);
  const t=new THREE.DataTexture(a,FW,FH,THREE.RGBAFormat,THREE.HalfFloatType);t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;
  const get=A=>(x,z)=>{const i=clamp((x-FX)/CX|0,0,FW-1),j=clamp((z-FZ)/CZ|0,0,FH-1);return A[j*FW+i]};
  return FIELD={tex:t,shore:get(sh),path:get(pa),rock:get(bl)} }

// ---------------------------------------------------------------- the meadow colour, one GLSL function for terrain and grass
export const MEADOW = `
uniform sampler2D uField;
const vec3 gHi=vec3(HI), gLit=vec3(LIT), gMid=vec3(MID), gSh=vec3(SH), gCool=vec3(COOL);
vec4 fieldAt(vec2 p){return texture2D(uField,(p-vec2(-48.,-64.))/vec2(96.,88.));}
// the hills on either side: ribbons of low blossom that follow the slope, each its own colour, with grass left between them
vec3 blossom(vec3 w,vec3 c,float sun,float br,float fine){
  vec2 p=w.xz; float k=w.y*.86+fbm2(p*.075+11.)*2.2, i=floor(k), f=fract(k)+br*.16, g=fbm2(p*vec2(.055,.085)+i*5.7);
  float m=smoothstep(.10,.18,f)*smoothstep(.74,.64,f)*smoothstep(.33,.43,g+fine*.12), h=fract(i*.381966+.12);
  vec3 a=h<.30?vec3(.90,.36,.58):h<.52?vec3(.48,.38,.82):h<.76?vec3(.94,.50,.62):vec3(.95,.78,.30), t=h<.30?vec3(.98,.66,.78):h<.52?vec3(.72,.62,.95):h<.76?vec3(1.,.80,.84):vec3(1.,.93,.58);
  float s=vnoise(p*vec2(1.5,2.6)+i*3.)+fine*.5; vec3 b=mix(a,t,smoothstep(.40,.50,s)); b=mix(b,mix(t,vec3(1.),.45),smoothstep(.70,.78,s)*.8); b=mix(b*vec3(.60,.62,.84),b,.25+.75*sun);
  return mix(c,b,m*smoothstep(.18,.30,vnoise(p*vec2(2.6,4.4)+7.)+.10)); }
// returns meadow colour; sun = 0 in shadow .. 1 in light
vec3 meadow(vec3 w,vec3 n,out float sun){
  vec2 p=w.xz; float wob=vnoise(p*.42+3.);
  float big=fbm2(vec2(p.x*.062+1.7,p.y*.125+wob*.28+5.));                 // calm masses, wider than deep
  vec2 st=vec2(p.x*.5+n.x*2.5,p.y*1.35-p.x*.12+n.z*2.5);                  // strokes lie along the slope
  float br=vnoise(st*1.5+wob)-.5, fine=vnoise(st*vec2(3.1,5.2))-.5;
  sun=treeShade(w)*(1.-fieldAt(p).b*.92);
  sun=smoothstep(.34,.62,sun+br*.22+fine*.1);
  float l=.60+(big-.47)*1.75+(dot(n,uSun)-.74)*1.15+br*.24+fine*.09-.20*smoothstep(8.5,12.5,p.y);
  vec3 c=mix(gSh,gMid,smoothstep(.20,.29,l)); c=mix(c,gLit,smoothstep(.44,.52,l)); c=mix(c,gHi,smoothstep(.76,.86,l)*.9);
  vec3 d=mix(gCool,gSh,smoothstep(.35,.6,l+fine*.3)); d=mix(d,gMid,smoothstep(.8,.9,l)*.35);
  c=mix(d,c,sun); float hx=abs(p.x); if(hx>13.5)c=mix(c,blossom(w,c,sun,br,fine),smoothstep(14.,17.,hx+br*3.)*smoothstep(46.,38.,hx)*smoothstep(23.,17.5,p.y));
  return c;
}
vec3 windAt(vec2 p){ float t=uTime*uWind; vec2 d=vec2(.92,.39);            // xy push, z gust strength: long waves crossing the field
  float g=vnoise(p*vec2(.13,.085)-d*t*.42)*.72+vnoise(p*.4-d*t*.95+9.)*.28, gust=smoothstep(.34,.78,g);
  float fl=sin(t*1.9+p.x*1.7+p.y*1.1)*.55+sin(t*3.1+p.x*4.1-p.y*2.3)*.3;
  return vec3(d*(.08+gust*.8+fl*.13),gust); }
`.replace(/\((HI|LIT|MID|SH|COOL)\)/g,(m,k)=>{const c=col({HI:'#e3f297',LIT:'#b7df80',MID:'#80c67a',SH:'#50a77e',COOL:'#3a9083'}[k]);return `(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`});
export const meadowUniforms=(e={})=>uniforms({uField:{value:field().tex},...e});

// ---------------------------------------------------------------- terrain
export function terrain(q=1){
  const axis=(n,parts)=>{const tot=parts.reduce((s,p)=>s+p[2],0),a=[parts[0][0]];for(const [f,t,w] of parts){const k=Math.max(2,Math.round(n*w/tot));for(let i=1;i<=k;i++)a.push(lerp(f,t,i/k))}return a};
  const s=lerp(.62,1,clamp((q-.5)*2)), xs=axis(172*s,[[-48,-24,10],[-24,-13,14],[-13,13,124],[13,24,14],[24,48,10]]), zs=axis(150*s,[[-64,-34,12],[-34,-12,34],[-12,12.5,98],[12.5,24,6]]);
  const W=xs.length,H=zs.length,pos=new Float32Array(W*H*3),nor=new Float32Array(W*H*3),idx=new Uint32Array((W-1)*(H-1)*6); let o=0;
  const hy=new Float32Array(W*H); for(let j=0;j<H;j++)for(let i=0;i<W;i++){const k=j*W+i,y=hy[k]=groundY(xs[i],zs[j]);pos[k*3]=xs[i];pos[k*3+1]=y;pos[k*3+2]=zs[j]}
  const n=new THREE.Vector3(); for(let j=0;j<H;j++)for(let i=0;i<W;i++){const a=Math.max(0,i-1),b=Math.min(W-1,i+1),c=Math.max(0,j-1),d=Math.min(H-1,j+1),k=j*W+i;n.set(-(hy[j*W+b]-hy[j*W+a])/(xs[b]-xs[a]),1,-(hy[d*W+i]-hy[c*W+i])/(zs[d]-zs[c])).normalize();nor.set([n.x,n.y,n.z],k*3);
    if(i<W-1&&j<H-1){idx[o++]=k;idx[o++]=k+W;idx[o++]=k+1;idx[o++]=k+1;idx[o++]=k+W;idx[o++]=k+W+1}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setIndex(new THREE.BufferAttribute(idx,1));
  const m=new THREE.ShaderMaterial({uniforms:meadowUniforms(),
    vertexShader:`varying vec3 vW,vN; void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:GLSL+MEADOW+`varying vec3 vW,vN;
      vec3 pebbles(vec2 p,out float h){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;vec2 id=i;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),o=vec2(hash21(i+g),hash21(i+g+17.));float d=length((g+.15+o*.7-f)*vec2(1.,1.3));if(d<a){b=a;a=d;id=i+g;}else b=min(b,d);}h=hash21(id+5.);return vec3(a,b-a,hash21(id+31.));}
      void main(){ vec3 n=normalize(vN); vec2 p=vW.xz; vec4 f=fieldAt(p); float sun; vec3 c=meadow(vW,n,sun); float dist=distance(vW,cameraPosition);
        float a=vnoise(p*2.3)-.5, b=vnoise(p*6.5+4.)-.5, s2=vnoise(vec2(p.x*1.2,p.y*4.)+2.)-.5;
        // earth path: pale dry crown, darker edges, a few crumbs
        float e=f.g+(vnoise(p*1.1)-.5)*.42+b*.16*smoothstep(30.,14.,dist), pm=smoothstep(1.05,.95,e);
        if(pm>0.){ float l=.66-e*.24+a*.34+s2*.12+b*.12; vec3 k=mix(vec3(.62,.44,.30),vec3(.80,.62,.42),smoothstep(.33,.40,l)); k=mix(k,vec3(.93,.79,.58),smoothstep(.55,.63,l)); 
          k=mix(vec3(.34,.38,.42),k,.32+.68*sun); float h; vec3 pb=pebbles(p*4.6,h); k=mix(k,k*1.14,step(.86,h)*smoothstep(.34,.28,pb.x)*smoothstep(30.,16.,dist)); c=mix(c,k,pm*.94); }
        // waterline: earth lip, damp rim, then the bed
        float y=vW.y+a*.05+b*.03;
        vec3 earth=mix(vec3(.24,.27,.22),vec3(.52,.42,.29),smoothstep(-.3,.5,s2+a+.2)); earth=mix(earth*vec3(.62,.8,.86),earth,.35+.65*sun);
        c=mix(c,earth,smoothstep(.17,.10,y)*(1.-smoothstep(-.02,-.10,y)*.0)*.9);
        if(vW.y<.09){ float h; vec3 pb=pebbles(p*2.6+a*.4,h); vec3 pb2=pebbles(p*5.7+9.,h); float dep=clamp(-vW.y/1.5,0.,1.);
          vec3 sand=mix(vec3(.80,.76,.56),vec3(.36,.70,.66),smoothstep(.02,.75,dep)); sand*=1.+a*.10+s2*.10;
          float r1=step(.45,pb.z)*smoothstep(.02,.09,pb.y)*smoothstep(.62,.5,pb.x), r2=smoothstep(.03,.12,pb2.y)*smoothstep(.55,.42,pb2.x)*step(.4,pb2.z);
          vec3 st=mix(vec3(.62,.70,.66),vec3(.92,.86,.72),pb.z); st=mix(st,vec3(.34,.56,.58),smoothstep(.0,.8,dep)*.72); 
          vec3 bed=mix(sand,sand*vec3(.86,.93,.93),r2*.6); bed=mix(bed,st,r1*.75*(1.-dep*.55)); bed*=mix(vec3(.62,.80,.86),vec3(1.),sun);
          c=mix(c,bed,smoothstep(.035,-.035,y)); }
        gl_FragColor=vec4(aerial(softlight(shady(c,min(sun,dapple(vW))),n,lamps(vW,n)),dist),1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new THREE.Mesh(g,m);mesh.name='terrain';mesh.frustumCulled=false;return mesh }

// ---------------------------------------------------------------- plant builder: ribbons, petals and stems baked into one swaying mesh
class Plants{
  constructor(n=30000){this.n=0;this.i=[];this.p=new Float32Array(n*3);this.o=new Float32Array(n*3);this.c=new Float32Array(n*3);this.s=new Float32Array(n*3)}
  grow(){for(const k of['p','o','c','s']){const a=new Float32Array(this[k].length*2);a.set(this[k]);this[k]=a}}
  v(x,y,z,nx,ny,nz,r,g,b,rx,rz,w){if(this.n*3+3>this.p.length)this.grow();const k=this.n*3;this.p[k]=x;this.p[k+1]=y;this.p[k+2]=z;this.o[k]=nx;this.o[k+1]=ny;this.o[k+2]=nz;this.c[k]=r;this.c[k+1]=g;this.c[k+2]=b;this.s[k]=rx;this.s[k+1]=rz;this.s[k+2]=w;return this.n++}
  // ribbon: x,y,z start; az heading; el elevation; curl change of elevation along it; len, w width; seg; shape(t) 0..1; colours c0,c1[,mid rib]; cup folds the middle; sway [root x, root z, base height, gain]; roll twists
  ribbon(o){ const {az,len,w,seg=4,shape=t=>1-t*t*.98,c0,c1,rib,cup=0,curl=0}=o,ca=Math.cos(az),sa=Math.sin(az),ro=o.roll||0; let {x,y,z}=o,e=o.el,prev=null; const d=len/seg, sw=o.sway||[x,z,y,.28], cols=rib||cup?3:2;
    for(let i=0;i<=seg;i++){const t=i/seg,W=w*shape(t)*.5,ce=Math.cos(e),se=Math.sin(e); let sx=-sa,sy=0,sz=ca, nx=-se*ca,ny=ce,nz=-se*sa;
      if(ro){const cr=Math.cos(ro),sr=Math.sin(ro);const a=sx*cr+nx*sr,b=sy*cr+ny*sr,c=sz*cr+nz*sr;nx=nx*cr-sx*sr;ny=ny*cr-sy*sr;nz=nz*cr-sz*sr;sx=a;sy=b;sz=c}
      const h=Math.max(0,y-sw[2]),k=sw[3]*h*Math.min(1,h*.9+.15), m=o.mid?o.mid(t):t, r=lerp(c0.r,c1.r,m),g=lerp(c0.g,c1.g,m),b=lerp(c0.b,c1.b,m), row=[];
      const last=i===seg&&W<w*.03; if(last)row.push(this.v(x,y,z,nx,ny,nz,r,g,b,sw[0],sw[1],k)); else for(let j=0;j<cols;j++){const u=cols===2?j*2-1:j-1,q=cols===3&&j!==1?cup*W:0,L=cols===3&&j===1&&rib;
        row.push(this.v(x+sx*W*u+nx*q,y+sy*W*u+ny*q,z+sz*W*u+nz*q, nx-sx*u*cup*.9,ny-sy*u*cup*.9,nz-sz*u*cup*.9, L?rib.r:r,L?rib.g:g,L?rib.b:b,sw[0],sw[1],k))}
      if(prev)for(let j=0;j<cols-1;j++){const a=prev[j],b2=prev[j+1];if(row.length===1)this.i.push(a,b2,row[0]);else this.i.push(a,b2,row[j],b2,row[j+1],row[j])}
      prev=row; if(i<seg){x+=ca*ce*d;y+=se*d;z+=sa*ce*d;e+=curl/seg} } return {x,y,z,e} }
  stem(o){const e=this.ribbon(o);this.ribbon({...o,roll:Math.PI/2});return e}
  // small lathe (cattail heads, flower centres)
  lathe(x,y,z,prof,sides,c0,c1,sw){let prev=null;for(let i=0;i<prof.length;i++){const [r,h]=prof[i],row=[],t=i/(prof.length-1);for(let j=0;j<sides;j++){const a=j/sides*TAU,ca=Math.cos(a),sa=Math.sin(a),l=ca*-.6+sa*.4>.0?1:0,k=sw[3]*Math.max(0,y+h-sw[2])*Math.min(1,(y+h-sw[2])*.9+.15);row.push(this.v(x+ca*r,y+h,z+sa*r,ca,.35,sa,lerp(c1.r,c0.r,l),lerp(c1.g,c0.g,l),lerp(c1.b,c0.b,l),sw[0],sw[1],k))}
      if(prev)for(let j=0;j<sides;j++){const n=(j+1)%sides;this.i.push(prev[j],row[j],prev[n],prev[n],row[j],row[n])}prev=row}}
  mesh(name){const g=new THREE.BufferGeometry(),n=this.n*3,A=(k,a)=>g.setAttribute(k,new THREE.BufferAttribute(a.slice(0,n),3));A('position',this.p);A('normal',this.o);A('color',this.c);A('aSway',this.s);g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i),1));const m=new THREE.Mesh(g,plantMat());m.name=name;m.frustumCulled=false;return m}
}
let PM; const plantMat=()=>PM||(PM=new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexColors:true,uniforms:meadowUniforms(),
  vertexShader:GLSL+MEADOW+`attribute vec3 aSway; varying vec3 vC,vN,vW,vL; varying float vS; void main(){vec3 w=(modelMatrix*vec4(position,1.)).xyz; vec3 g=windAt(aSway.xy); w.xz+=g.xy*aSway.z; w.y-=dot(g.xy,g.xy)*aSway.z*.22; vW=w;vN=normal;vC=color;vS=treeShade(w);vL=lamps(w,vec3(0.,.6,.6));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader:GLSL+`varying vec3 vC,vN,vW,vL; varying float vS; void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); float l=dot(n,uSun);
    vec3 c=vC*mix(vec3(.80,.92,1.),vec3(1.05,1.04,.99),smoothstep(-.06,.10,l)); c=mix(c*vec3(.60,.80,.90),c,smoothstep(.35,.6,vS));
    gl_FragColor=vec4(aerial(relight(c,vW,n,vL),distance(vW,cameraPosition)),1.);
    #include <colorspace_fragment>
  }`}));

// ---------------------------------------------------------------- grass
const bladeGeo=seg=>{const p=[],ix=[];for(let i=0;i<seg;i++){const t=i/seg;p.push(-1,t,0,1,t,0)}p.push(0,1,0);for(let i=0;i<seg-1;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2)}const a=(seg-1)*2;ix.push(a,a+1,a+2);const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);return g};
// A blade takes its colour from the ground it stands on, and that never changes: bakeGrass() works it out once per blade, with the very same sums, and keeps it in a small table
const BW=256, BAKE={value:null}; let blades=[];
export function bakeGrass(R){ if(!GM||!blades.length||!R.getContext().getExtension('EXT_color_buffer_float'))return; const n=blades.reduce((s,b)=>s+b.R.length/4,0),H=Math.ceil(n/BW),A=new Float32Array(n*3),E=new Float32Array(n*2),I=new Float32Array(n); let k=0;
  for(const b of blades)for(let i=0;i<b.R.length/4;i++,k++){A.set([b.R[i*4],b.R[i*4+1],b.R[i*4+2]],k*3);E.set([b.E[i*3],b.E[i*3+1]],k*2);I[k]=k}
  const t=new THREE.WebGLRenderTarget(BW,H,{type:THREE.HalfFloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthBuffer:false}),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(A,3));g.setAttribute('aG',new THREE.BufferAttribute(E,2));g.setAttribute('aId',new THREE.BufferAttribute(I,1));
  const m=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:meadowUniforms({uSize:{value:new THREE.Vector2(BW,H)}}),vertexShader:GLSL+MEADOW+`attribute vec2 aG; attribute float aId; uniform vec2 uSize; varying vec4 vC; void main(){float sun; vec3 c=meadow(position,normalize(vec3(aG.x,1.,aG.y)),sun); vC=vec4(c,sun); gl_PointSize=1.; gl_Position=vec4((vec2(mod(aId,uSize.x),floor(aId/uSize.x))+.5)/uSize*2.-1.,0.,1.);}`,fragmentShader:`varying vec4 vC; void main(){gl_FragColor=vC;}`});
  const p=new THREE.Points(g,m),s=new THREE.Scene();p.frustumCulled=false;s.add(p);const keep=R.getRenderTarget();R.setRenderTarget(t);R.clear();R.render(s,new THREE.Camera());R.setRenderTarget(keep);g.dispose();m.dispose(); BAKE.value=t.texture;GM.defines={BAKED:1};GM.needsUpdate=true;blades=[] }
let GM; const grassMat=()=>GM||(GM=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:meadowUniforms({uBake:BAKE}),
  vertexShader:GLSL+MEADOW+`attribute vec4 aRoot,aDim; attribute vec3 aGround; attribute float aId; uniform sampler2D uBake; varying vec3 vC; 
    void main(){ float t=position.y,h=aDim.x,b=aDim.z,k=aDim.w; vec3 r=aRoot.xyz; vec4 cc=projectionMatrix*viewMatrix*vec4(r,1.); vec2 mg=1.4*vec2(projectionMatrix[0][0],projectionMatrix[1][1]);
      if(abs(cc.x)>cc.w+mg.x||abs(cc.y)>cc.w+mg.y){ vC=vec3(0.); gl_Position=vec4(0.,0.,9.,1.); return; }   // a blade outside the picture stops here
      float dist=distance(r,cameraPosition);
      vec2 dir=vec2(cos(aRoot.w),sin(aRoot.w)); vec3 wd=windAt(r.xz);
      vec3 cr=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]); vec3 side=normalize(mix(vec3(-dir.y,0.,dir.x)*(dot(vec2(-dir.y,dir.x),cr.xz)<0.?-1.:1.),cr,.45));
      vec2 lean=dir*b+wd.xy*(.34+.22*h); float L=length(lean); 
      vec3 p=r+vec3(lean.x*t*t,t*(1.-.38*min(L,1.6)*t),lean.y*t*t)*h;
      float w=max(aDim.y,dist*.0014)*(1.-t*t*.92); p+=side*position.x*w*.5*(t>.99?0.:1.);
      float sun; vec3 n=normalize(vec3(aGround.x,1.,aGround.y));
      #ifdef BAKED
      int id=int(aId+.5); vec4 bk=texelFetch(uBake,ivec2(id%256,id/256),0); vec3 c=bk.rgb; sun=bk.a;
      #else
      vec3 c=meadow(r,n,sun);
      #endif
      vec3 tip=mix(c*1.05,mix(vec3(.36,.66,.42),vec3(.90,.95,.46),sun),.10+.62*k*k), root=c*mix(vec3(.80,.92,.93),vec3(1.),smoothstep(6.,26.,dist));
      vC=mix(root,tip,smoothstep(.05,.95,t)); vC*=1.+wd.z*t*.10*sun; if(aGround.z>.5)vC*=mix(vec3(.66,.84,.88),vec3(1.),t);
      vC=aerial(softlight(shady(vC,min(sun,dapple(r))),n,lamps(p,n)),dist); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
  fragmentShader:`varying vec3 vC; void main(){gl_FragColor=vec4(vC,1.);
    #include <colorspace_fragment>
  }`}));
export function grass(q=1){
  const F=field(),S=shoreline(),r=rng(7),N=Math.round(68000*Math.pow(q,1.24)),G=new THREE.Group(),lod=[[],[]],mats=[grassMat(),grassMat()]; let n=0,guard=0;
  const tuft=(x,z,blades,h,w,spread,lean,edge)=>{ const y=groundY(x,z),e=.25,gx=-(groundY(x+e,z)-y)/e,gz=-(groundY(x,z+e)-y)/e,d=Math.hypot(x,z-16),A=lod[d<15?0:1],lit=r()*.55;
    for(let i=0;i<blades;i++){const a=r()*TAU,s=spread*Math.sqrt(r()),bx=x+Math.cos(a)*s,bz=z+Math.sin(a)*s; A.push(bx,y-gx*(bx-x)-gz*(bz-z)-.02,bz,a+r.range(-.5,.5), h*r.range(.6,1.15),w*r.range(.75,1.25),lean*r.range(.3,1.2),clamp(lit+r()*.5), clamp(gx,-1,1),clamp(gz,-1,1),edge?1:0);n++} };
  const ok=(x,z)=>F.rock(x,z)<.5&&clearOf(x,z);
  // fringe hanging over the waterline, in uneven runs
  const ring=[...S.pond,...S.pond,...S.stream.filter(p=>p.z>-30)]; const fringe=N*.2;
  while(n<fringe&&guard++<60000){const p=r.pick(ring),run=noise(p.x*.9+40,p.z*.9);if(r()>smooth(.25,.6,run)+.12)continue;const o=.3+r()*r()*1.1,x=p.x+p.nx*o+r.range(-.25,.25),z=p.z+p.nz*o+r.range(-.25,.25);if(!ok(x,z)||F.path(x,z)<1.05||shore(x,z)<.26)continue;const f=z>7?lerp(.5,1,smooth(2.5,5.5,Math.abs(x))):1;tuft(x,z,4+(r()*4|0),r.range(.26,.5)*lerp(.75,1.25,run)*f,.026,.13,.85,true)}
  // the field, sampled as seen from the visitor so nearby ground gets most of the blades
  guard=0; while(n<N&&guard++<400000){ const from=r(),oz=from<.6?16:from<.85?2:-10,ang=(r()-.5)*(from<.6?1.75:2.5),d=(from<.6?3.2:2.5)+58*Math.pow(r(),1.75),x=Math.sin(ang)*d,z=oz-Math.cos(ang)*d; if(Math.abs(x)>46||z<-60)continue;
    const s=F.shore(x,z);if(s<.32||F.path(x,z)<1.0+r()*.35||!ok(x,z))continue; const far=Math.hypot(x,z-14),patch=fbm(x*.33+9,z*.5+3); if(r()>smooth(.18,.6,patch)+.25)continue;
    const near=1-smooth(8,30,far),low=z>8&&z<12.5?lerp(.55,1,smooth(2.6,5,Math.abs(x))):1; tuft(x,z,far>28?3:4+(r()*3|0),low*lerp(.2,.3,near)*lerp(.6,1.5,patch)*(1+.35*(1-smooth(.4,2,s))),lerp(.05,.024,near),lerp(.3,.16,near),r.range(.4,.95),false) }
  // the meadow is cut into patches, so patches outside the picture cost nothing
  blades=[]; let first=0; lod.forEach((all,l)=>{ const cell=new Map(); for(let i=0;i<all.length;i+=11){const k=Math.floor((all[i]+48)/12)+'_'+Math.floor((all[i+2]+60)/(l?15:9)); let a=cell.get(k); if(!a)cell.set(k,a=[]); for(let j=0;j<11;j++)a.push(all[i+j])}
    for(const a of cell.values()){ const g=bladeGeo(l?1:3),c=a.length/11,R=new Float32Array(c*4),D=new Float32Array(c*4),E=new Float32Array(c*3),box=new THREE.Box3();for(let i=0;i<c;i++){const k=i*11;for(let j=0;j<4;j++){R[i*4+j]=a[k+j];D[i*4+j]=a[k+4+j]}for(let j=0;j<3;j++)E[i*3+j]=a[k+8+j];box.expandByPoint(new THREE.Vector3(a[k],a[k+1],a[k+2]))}
      g.setAttribute('aRoot',new THREE.InstancedBufferAttribute(R,4));g.setAttribute('aDim',new THREE.InstancedBufferAttribute(D,4));g.setAttribute('aGround',new THREE.InstancedBufferAttribute(E,3));{const I=new Float32Array(c);for(let i=0;i<c;i++)I[i]=first+i;first+=c;g.setAttribute('aId',new THREE.InstancedBufferAttribute(I,1));blades.push({R,E})}g.instanceCount=c;box.expandByScalar(1);g.boundingSphere=box.getBoundingSphere(new THREE.Sphere());g.boundingBox=box;const m=new THREE.Mesh(g,mats[l]);m.name=l?'grass-far':'grass-near';G.add(m) } });
  G.add(foreground(q)); G.name='grass'; return G }

// long bending blades and pale seed heads in the two lower corners of the opening view
function foreground(q){ const P=new Plants(12000),r=rng(90),dark=[col('#2f8272'),col('#3b9276'),col('#4aa07a')],tips=[col('#8fcf74'),col('#a8db78'),col('#74bd78')],hot=col('#eaf59a'),hotR=col('#8cc968');
  const clump=(cx,cz,n,spread,h0,h1,inward)=>{for(let i=0;i<n*lerp(.35,1,q);i++){const a=r()*TAU,s=spread*Math.sqrt(r()),x=cx+Math.cos(a)*s*1.35,z=cz+Math.sin(a)*s*.8;if(shore(x,z)<.2)continue;const y=groundY(x,z)-.04,h=r.range(h0,h1)*(1-.35*s/spread),l=r()<.24,az=r()<.55?(inward>0?0:Math.PI)+r.range(-1.1,1.1):r()*TAU;
      P.ribbon({x,y,z,az,el:r.range(1.25,1.52),curl:-r.range(.5,l?2.3:1.7),len:h,w:r.range(.022,.05),seg:l?7:5,shape:t=>Math.min(1,.55+t*2)*(1-Math.pow(t,2.2)),c0:l?hotR:r.pick(dark),c1:l?hot:r.pick(tips),cup:l?.5:0,rib:l?col('#cfe887'):undefined,mid:t=>smooth(.05,.95,t),sway:[x,z,y,.2]})}};
  const seed=(x,z,h,az,lean)=>{const y=groundY(x,z)-.04,sw=[x,z,y,.2],e=P.stem({x,y,z,az,el:1.5,curl:-lean,len:h,w:.016,seg:7,shape:()=>1,c0:col('#6fb56f'),c1:col('#d9e08c'),sway:sw});
    const n=11;for(let i=0;i<n;i++){const t=i/n,s=i%2?1:-1,L=.34;const x2=e.x+Math.cos(az)*Math.cos(e.e)*L*t,y2=e.y+Math.sin(e.e)*L*t,z2=e.z+Math.sin(az)*Math.cos(e.e)*L*t;
      P.ribbon({x:x2,y:y2,z:z2,az:az+s*.42,el:e.e+.12*s,curl:-.3,len:.13*(1-.35*t),w:.042,seg:3,shape:u=>Math.sin(Math.PI*Math.min(1,u*.86+.14)),c0:col('#dcbf6a'),c1:col('#fff3bd'),cup:.5,rib:col('#f6dd8c'),sway:sw});
      if(i%2)P.ribbon({x:x2,y:y2,z:z2,az:az+s*.25,el:e.e+.25,curl:-.4,len:.2,w:.006,seg:2,c0:col('#eadb95'),c1:col('#fff8d8'),sway:sw})}};
  clump(-3.75,11.25,190,.85,.6,1.3,1);clump(-5.0,10.9,170,1.15,.8,1.5,1);clump(-2.7,11.75,60,.5,.3,.6,1);clump(-7,10.2,110,1.4,.7,1.4,1);
  clump(3.85,11.35,170,.8,.55,1.15,-1);clump(5.1,11,170,1.15,.75,1.45,-1);clump(2.8,11.85,50,.5,.25,.52,-1);clump(7,10.2,110,1.4,.6,1.3,-1);
  for(const s of[[-3.35,11.2,1.2,.2,.62],[-3.8,11,1.5,.5,.5],[-3.0,11.45,.85,-.2,.75],[-4.5,10.9,1.75,-.3,.45],[3.5,11.3,1.15,2.9,.62],[4.1,11.1,1.5,3.4,.5],[3.1,11.6,.78,2.7,.75]])if(shore(s[0],s[1])>.15)seed(...s);
  return P.mesh('grass-foreground') }

// ---------------------------------------------------------------- rocks
const ICO={}; const ico=d=>{ if(ICO[d])return ICO[d]; const g=new THREE.IcosahedronGeometry(1,d).attributes.position.array,m=new Map(),v=[],ix=[];for(let i=0;i<g.length;i+=3){const k=Math.round(g[i]*1e4)+','+Math.round(g[i+1]*1e4)+','+Math.round(g[i+2]*1e4);let j=m.get(k);if(j===undefined){j=v.length/3;m.set(k,j);v.push(g[i],g[i+1],g[i+2])}ix.push(j)}
  const keep=[];for(let i=0;i<ix.length;i+=3)if(Math.max(v[ix[i]*3+1],v[ix[i+1]*3+1],v[ix[i+2]*3+1])>-.42)keep.push(ix[i],ix[i+1],ix[i+2]);return ICO[d]={v,ix:keep}};
// a boulder is a sphere shaved by a dozen planes, with softened edges: flat hewn faces and a clear silhouette
function boulder(o,detail,out){ const {v,ix}=ico(detail),r=rng(o.seed+1),pl=[],add=(a,e,h)=>pl.push([Math.cos(a)*Math.cos(e),Math.sin(e),Math.sin(a)*Math.cos(e),h,r()]);
  const slab=o.slab, n=slab?8:5+(r()*2|0),a0=r()*TAU; add(r()*TAU,Math.PI/2-(slab?.03:r.range(.12,.42)),slab?.5:r.range(.62,.82)); if(!slab)add(r()*TAU,r.range(.75,1.05),r.range(.74,.9));
  for(let i=0;i<n;i++)add(a0+i/n*TAU+r.range(-.4,.4)*(slab?.5:1),slab?.1:r.range(-.05,.42),r.range(.74,1)); if(!slab)for(let i=0;i<4;i++)add(r()*TAU,r.range(.35,.95),r.range(.86,1.02));
  const K=slab?22:24,N=v.length/3,P=new Float32Array(N*3),M=new Float32Array(N*3),ED=new Float32Array(N),FT=new Float32Array(N),c=Math.cos(o.rot),s=Math.sin(o.rot),sx=o.w*.62,sy=o.h*.95,sz=o.d*.62,ph=r()*50;
  for(let i=0;i<N;i++){const x=v[i*3],y=v[i*3+1],z=v[i*3+2];let e=Math.exp(-K*1.12),m1=9,m2=9,ft=.5;for(const p of pl){const d=x*p[0]+y*p[1]+z*p[2];if(d>.12){const q=p[3]/d;e+=Math.exp(-K*q);if(q<m1){m2=m1;m1=q;ft=p[4]}else if(q<m2)m2=q}}let R=-Math.log(e)/K; R*=1+(noise(x*2.6+ph,z*2.6+y*2.1)-.5)*.09+(noise(x*6+ph,z*6-y*5)-.5)*.035;
    FT[i]=ft; ED[i]=1-smooth(.02,.10,m2-m1); const X=x*R*sx,Z=z*R*sz;P[i*3]=X*c+Z*s+o.x;P[i*3+1]=Math.max(y,-.4)*R*sy+o.y;P[i*3+2]=-X*s+Z*c+o.z}
  for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,d=ix[i+2]*3,ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],wx=P[d]-P[a],wy=P[d+1]-P[a+1],wz=P[d+2]-P[a+2],nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;for(const k of[a,b,d]){M[k]+=nx;M[k+1]+=ny;M[k+2]+=nz}}
  const base=out.p.length/3;for(let i=0;i<N;i++){const k=i*3,l=Math.hypot(M[k],M[k+1],M[k+2])||1;out.p.push(P[k],P[k+1],P[k+2]);out.e.push(ED[i],FT[i]);out.n.push(M[k]/l,M[k+1]/l,M[k+2]/l);out.a.push(o.g,slab?0:o.moss,o.tint,o.warm)}for(const i of ix)out.i.push(base+i) }
export function rocks(q=1){ const L=layout(),out={p:[],n:[],a:[],e:[],i:[]},hi=q>.75;
  for(const o of L.rocks)boulder(o,o.w>.75?(hi?7:4):o.w>.4?(hi?4:3):o.w>.27?2:1,out); for(const o of L.slabs)boulder(o,hi?4:3,out);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(out.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(out.n,3));g.setAttribute('aEdge',new THREE.Float32BufferAttribute(out.e,2));g.setAttribute('aRock',new THREE.Float32BufferAttribute(out.a,4));g.setIndex(out.i);
  const m=new THREE.ShaderMaterial({uniforms:meadowUniforms(),
    vertexShader:`attribute vec4 aRock; attribute vec2 aEdge; varying vec4 vR; varying vec2 vE; varying vec3 vW,vN; void main(){vE=aEdge;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normal;vR=aRock;gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:GLSL+MEADOW+`varying vec4 vR; varying vec2 vE; varying vec3 vW,vN;
      void main(){ vec3 n=normalize(vN),a=abs(n); vec2 p=a.y>.72?vW.xz:(a.x>a.z?vW.zy:vW.xy); p+=vR.w*9.;
        float b=fbm2(p*2.1)-.5, hatch=vnoise(vec2(p.x*2.2+p.y*1.5,p.y*9.-p.x*4.))-.5, chip=vnoise(p*7.)-.5; float dist=distance(vW,cameraPosition), near=smoothstep(26.,9.,dist);
        float s=smoothstep(.3,.6,treeShade(vW)), l=dot(n,uSun)+(vE.y-.5)*.24+b*.09+hatch*.13;
        vec3 deep=vec3(.150,.235,.330), sh=vec3(.255,.345,.425), mid=vec3(.44,.475,.475), lit=vec3(.80,.72,.57), hi=vec3(1.,.93,.75);
        vec3 c=mix(deep,sh,smoothstep(-.42,-.30,l)); c=mix(c,mid,smoothstep(.10,.16,l)); 
        float lt=smoothstep(.455,.49,l); lt=max(lt,smoothstep(.30,.34,l)*smoothstep(.10,.14,chip+hatch*.5)*near);   // flecks only near the light edge
        c=mix(c,lit,lt*s); c=mix(c,hi,smoothstep(.76,.81,l)*s); c=mix(c,c*vec3(.70,.86,1.),(1.-s)*.55);
        float ed=smoothstep(.45,.62,vE.x+chip*.75+hatch*.35-.12)*near; c=mix(c,mix(mix(sh,mid,.7),hi,smoothstep(.16,.30,l)*s),ed*.8);                 // broken light along the worn edges
        c=mix(c,vec3(.45,.36,.31),smoothstep(.12,-.25,n.y)*smoothstep(.34,.04,vW.y-max(vR.x,0.))*.45);                       // warm bounce low down
        float cr=abs(vnoise(p*vec2(1.3,2.1)+vR.w*20.)-.5); c*=1.-smoothstep(.022,.008,cr)*.30*near*step(.3,vR.w);             // one or two cracks
        c*=vR.z*mix(vec3(.98,1.,1.04),vec3(1.04,1.,.95),vR.w);
        float m=smoothstep(.575,.615,n.y*.62+b*.75+vR.y*.42+chip*.20)*step(.22,vR.y)*smoothstep(.10,.22,vW.y);
        float ms; vec3 mc=meadow(vW,vec3(0.,1.,0.),ms); mc=mix(vec3(.13,.38,.25),vec3(.46,.70,.22),smoothstep(.42,.52,l+hatch*.3)*s); mc=mix(mc,vec3(.74,.88,.36),smoothstep(.80,.88,l+hatch*.4)*s); c=mix(c,mc,m);
        float y=vW.y+b*.09; c=mix(c,c*vec3(.52,.67,.72),smoothstep(.062,.045,y)*smoothstep(-.5,-.05,-vR.x+.35)); c=mix(c,vec3(.24,.50,.50),smoothstep(.0,-.5,vW.y)*.75);   // wet band, then under water
        float gr=smoothstep(.10,.0,vW.y-vR.x)*step(.12,vR.x); c=mix(c,vec3(.13,.33,.27),gr*.55);
        gl_FragColor=vec4(aerial(softlight(c,n,lamps(vW,n)),dist),1.);
        #include <colorspace_fragment>
      }`});
  const mesh=new THREE.Mesh(g,m);mesh.name='rocks';mesh.frustumCulled=false;return mesh }

// ---------------------------------------------------------------- flowers
const petal=(p=.75)=>t=>Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(clamp(t*.94+.03),p))),.62);
export function flowers(q=1){ const P=new Plants(60000),S=shoreline(),F=field(),r=rng(23);
  const swordC=[[col('#2f8a78'),col('#8fcf80')],[col('#3f9a7a'),col('#b3e08a')],[col('#27776f'),col('#6dbb85')]];
  const vio=[col('#6f63cf'),col('#8576dd'),col('#5f6bd6'),col('#9a86e6')],pale=col('#cfc6fb'),sig=col('#ffe27a');
  const iris=(x,z,h,far)=>{ const y=groundY(x,z),az=r()*TAU,sw=[x,z,y,.16],e=P.stem({x,y,z,az,el:1.54,curl:-.12,len:h,w:far?.026:.021,seg:3,shape:()=>1,c0:col('#3f9a72'),c1:col('#7cc277'),sway:sw}),v=r.pick(vio),v2=v.clone().lerp(pale,.6),sc=r.range(.85,1.1)*(far?1.18:1);
    const fallS=t=>t>.999?0:t<.38?lerp(.3,.62,t/.38):.62+.42*Math.sin((t-.38)/.62*Math.PI*.98)-.8*smooth(.6,1.02,t);
    for(let i=0;i<3;i++){const a=az+i*TAU/3+r.range(-.15,.15);
      P.ribbon({x:e.x,y:e.y,z:e.z,az:a,el:.62,curl:-2.05,len:.165*sc,w:.115*sc,seg:far?6:8,shape:fallS,c0:sig,c1:v,cup:-.3,rib:undefined,mid:t=>smooth(.16,.42,t),sway:sw});
      P.ribbon({x:e.x,y:e.y,z:e.z,az:a+1.05,el:.98,curl:1.05,len:.15*sc,w:.1*sc,seg:far?3:5,shape:t=>Math.pow(Math.sin(Math.PI*Math.pow(clamp(t*.9+.05),1.1)),.6),c0:v,c1:v2,cup:.6,mid:t=>smooth(.3,1,t),sway:sw})}
    if(!far)P.ribbon({x:e.x,y:e.y-.1,z:e.z,az:az+1,el:1.35,curl:-.1,len:.13,w:.035,seg:2,c0:col('#6fb873'),c1:col('#b9dc92'),sway:sw}) };
  const sword=(x,z,h,w,seg)=>{const y=groundY(x,z)-.05,c=r.pick(swordC),bent=r()<.18;P.ribbon({x,y,z,az:r()*TAU,el:r.range(1.28,1.53),curl:-(bent?r.range(1.1,1.9):r.range(.1,.5)),len:h,w,seg:bent?seg+2:seg,shape:t=>Math.min(1,.7+t)*(1-Math.pow(t,3)),c0:c[0],c1:c[1],mid:t=>smooth(.1,1,t),cup:.35,sway:[x,z,y,.16]})};
  // [angle, leaves, blooms, leaf height, spread]
  for(const [deg,L,B,h,sp] of [[139,34,7,.78,.55],[144,16,3,.6,.4],[182,30,6,.85,.7],[208,40,9,.8,.8],[229,24,5,.72,.5],[313,30,7,.78,.6],[331,38,9,.82,.75],[352,20,4,.75,.5],[14,28,6,.8,.6],[39,26,5,.72,.55],[62,14,3,.5,.35]]){ const p=S.at(deg),far=p.z<2;
    for(let i=0;i<L*1.7*lerp(.7,1,q);i++){const u=(r()+r()-1)*sp,o=.18+r()*.5,x=p.x-p.nz*u+p.nx*o,z=p.z+p.nx*u+p.nz*o;if(F.rock(x,z)>.6||!clearOf(x,z))continue;sword(x,z,h*r.range(.55,1.1),r.range(.034,.056)*(far?1.25:1),3)}
    for(let i=0;i<B*lerp(.75,1,q);i++){const u=(r()+r()-1)*sp*.95,o=.22+r()*.4,x=p.x-p.nz*u+p.nx*o,z=p.z+p.nx*u+p.nz*o;if(!clearOf(x,z))continue;iris(x,z,h*r.range(.82,1.2),far)} }
  // reeds and cattails
  for(const [deg,n,c,h] of [[174,30,6,1.35],[187,16,3,1.15],[8,22,5,1.3],[34,14,3,1.1],[133,16,4,1.1],[56,14,3,1.0],[326,16,4,1.1],[214,14,3,1.15]]){ const p=S.at(deg);
    const at=()=>{const u=(r()+r()-1)*.75,o=r.range(-.35,.3);return[p.x-p.nz*u+p.nx*o,p.z+p.nx*u+p.nz*o]};
    for(let i=0;i<n*lerp(.7,1,q);i++){const [x,z]=at();if(!clearOf(x,z))continue;const y=groundY(x,z);P.ribbon({x,y,z,az:r()*TAU,el:r.range(1.36,1.54),curl:-r.range(.1,1.0),len:h*r.range(.6,1.05)-Math.min(0,y),w:.03,seg:5,shape:t=>1-Math.pow(t,2.4),c0:r.pick([col('#3c9270'),col('#54a878')]),c1:r.pick([col('#a9da80'),col('#c6e58c'),col('#86c878')]),sway:[x,z,y,.17]})}
    for(let i=0;i<c;i++){const [x,z]=at();if(!clearOf(x,z))continue;const y=groundY(x,z),H=h*r.range(.8,1.12)-Math.min(0,y),sw=[x,z,y,.13],e=P.stem({x,y,z,az:r()*TAU,el:1.55,curl:-.08,len:H,w:.028,seg:4,shape:()=>1,c0:col('#5aa873'),c1:col('#b4cf86'),sway:sw}),k=r.range(.8,1.15);
      P.lathe(e.x,e.y-.05,e.z,[[.004,0],[.018*k,.012],[.024*k,.04],[.025*k,.15*k],[.019*k,.2*k],[.004,.215*k]],7,col('#c99468'),col('#94706a'),sw);P.ribbon({x:e.x,y:e.y+.16*k,z:e.z,az:0,el:1.55,len:.12,w:.012,seg:1,c0:col('#b9a36c'),c1:col('#e9dba0'),sway:sw})} }
  // meadow drifts: long loose streaks, not discs
  const K={w:[col('#fffdf6'),col('#e9f0fb'),col('#ffd95e')],y:[col('#fff39c'),col('#ffe26a'),col('#f8c654')],p:[col('#ffdbe6'),col('#f6a9c4'),col('#fff0b0')],b:[col('#d9d5ff'),col('#a9a4ee'),col('#fff3b0')]};
  const flower=(x,z,k,near,s,h)=>{const y=groundY(x,z),[a,b,m]=K[k],sw=[x,z,y,.2],az=r()*TAU,e=P.ribbon({x,y,z,az,el:1.45,curl:-.25,len:h,w:near?.012:.016,seg:near?2:1,shape:()=>1,c0:near?col('#5fb277'):col('#92cf7c'),c1:col('#b4de85'),sway:sw}),n=near?(k==='w'?8:5):5,tl=r.range(.1,.45);
    for(let i=0;i<n;i++){const A=az+i/n*TAU;P.ribbon({x:e.x,y:e.y,z:e.z+.0,az:A,el:.32+tl*Math.sin(A)*-1,curl:near?-.35:0,len:s*r.range(.88,1.08),w:s*(k==='w'&&near?.5:.92),seg:near?3:2,shape:near?petal(.62):t=>t<.4?.55:t<.9?1:.0,c0:b,c1:a,sway:sw})}
    P.lathe(e.x,e.y-.004,e.z,near?[[s*.27,0],[s*.24,s*.14],[s*.1,s*.2]]:[[s*.36,0],[.001,s*.24]],near?6:4,m,m.clone().multiplyScalar(.86),sw)};
  const leafy=(x,z)=>{const y=groundY(x,z);for(let i=0;i<4;i++)P.ribbon({x,y,z,az:r()*TAU,el:r.range(.5,1.1),curl:-.7,len:r.range(.1,.18),w:.05,seg:3,shape:petal(.8),c0:col('#4aa179'),c1:col('#9ad47c'),cup:.4,sway:[x,z,y,.15]})};
  // [x, z, half length, half depth, angle, kind, count]
  for(const [cx,cz,lx,lz,an,k,n] of [[-4.6,11,1.3,.45,.15,'w',26],[-6.3,10.5,1.2,.5,-.2,'p',14],[4.7,11.1,1.2,.45,-.1,'y',26],[6.6,10.3,1.2,.6,.3,'w',22],[1.5,11.1,1.3,.4,.12,'w',20],[-1.4,10.9,1.1,.4,-.1,'y',18],[.2,11.6,1.2,.3,0,'p',9],
    [10.4,1.6,1.8,.35,1.45,'w',34],[10.2,-2.6,1.6,.5,.9,'y',30],[13.7,1.5,2.4,.6,1.3,'p',26],[14.2,-4.5,2.6,.8,.5,'w',46],[-10.9,1,2.2,.5,1.5,'y',34],[-12.8,-1.4,2.4,.8,.7,'w',56],[-9.6,-5.6,1.8,.6,.5,'p',30],[-14.5,-7.5,3.2,.8,.25,'y',50],[-9.2,-12.5,1.2,.5,1.1,'w',26],
    [7.2,-11.8,1.5,.5,.8,'w',30],[10.8,-10.4,1.5,.5,.6,'b',26],[-19,-12.5,3.5,.9,.2,'w',52],[-7.8,-17,2.6,.7,.2,'y',34],[-22,-20,4,1.2,.1,'p',34],[7,-19.5,2.6,.8,.1,'w',36],[16.5,-10.5,2,.6,.3,'y',26],[-15,-27,5,1.2,.1,'w',44],[5,-28,3.5,1,.05,'y',30]]){
    const near=cz>7; for(let i=0;i<n*lerp(.6,1.5,clamp((q-.5)*2));i++){const u=(r()+r()+r()-1.5)*1.1,v=(r()+r()-1),x=cx+Math.cos(an)*u*lx-Math.sin(an)*v*lz,z=cz+Math.sin(an)*u*lx+Math.cos(an)*v*lz; if(F.shore(x,z)<.35||F.path(x,z)<1.2||F.rock(x,z)>.4||!clearOf(x,z))continue;const kk=r()<.12?r.pick(['w','y']):k,d=16-z;
      flower(x,z,kk,near,near?r.range(.036,.058):lerp(.066,.125,smooth(8,40,d))*r.range(.8,1.2),near?r.range(.16,.36):r.range(.24,.42));if(near&&r()<.5)leafy(x,z)} }
  const m=P.mesh('flowers');return m }

// ---------------------------------------------------------------- lilies
const bobV=`float t=uTime*uWind; vec2 o=vec2(instanceMatrix[3][0],instanceMatrix[3][2]); vec3 w=(instanceMatrix*vec4(position,1.)).xyz; vec2 r=w.xz-o; float ph=o.x*1.3+o.y*.9;
  w.y+=sin(t*.9+ph)*.009+(r.x*sin(t*.7+ph*1.7)+r.y*cos(t*.8+ph))*.022; w.xz+=vec2(sin(t*.31+ph),cos(t*.27+ph*1.3))*.03;`;
export function lilies(q=1){ const G=new THREE.Group(),r=rng(61),pads=[],blooms=[];
  // [x, z, long, short, angle, pads, blooms]
  for(const [cx,cz,a,b,an,n,f] of [[-5.9,3.9,1.9,.9,1.9,17,3],[-3.4,7.0,1.5,.65,.35,12,2],[5.7,5.3,1.7,.8,-.7,15,3],[7.3,.4,1.5,.7,1.5,11,2],[-6.3,-2.9,1.6,.7,-.6,12,2],[4.9,-3.6,1.5,.6,.5,10,2]]){ const mine=[];
    for(let i=0,g=0;i<n&&g<400;g++){const u=(r()+r()-1)*1.15,v=(r()+r()-1)*1.1,x=cx+Math.cos(an)*u*a-Math.sin(an)*v*b,z=cz+Math.sin(an)*u*a+Math.cos(an)*v*b,s=(r()<.3?r.range(.14,.22):r.range(.25,.42))*(1-.25*Math.abs(u));if(shore(x,z)>-.35||LAYOUTrockHit(x,z,s))continue;if(mine.some(p=>Math.hypot(p.x-x,p.z-z)<(p.s+s)*.86))continue;mine.push({x,z,s,i:i++})}
    pads.push(...mine); mine.filter(p=>p.s>.2).sort((p,k)=>Math.hypot(p.x-cx,p.z-cz)-Math.hypot(k.x-cx,k.z-cz)).filter((p,i)=>i%2===0).slice(0,f).forEach(p=>blooms.push({x:p.x+p.s*.8,z:p.z-p.s*.3,s:r.range(.8,1.15)})) }
  // pad: a disc with a notch, rim lifting unevenly
  const seg=q>.75?32:20,rings=[.0,.45,.86,1],p=[],ix=[],uv=[];for(let j=1;j<rings.length;j++)for(let i=0;i<=seg;i++){const a=.13+(TAU-.26)*i/seg,R=rings[j]*(1+(j>1?.025*Math.sin(a*5+1)+.02*Math.sin(a*9):0))*(i===0||i===seg?.97:1),lift=j===3?.085+.055*Math.sin(a*3+.8)+.03*Math.sin(a*7):j===2?.004:.012;p.push(Math.cos(a)*R,lift,Math.sin(a)*R);uv.push(Math.cos(a)*R,Math.sin(a)*R)}
  p.push(.06,.0,0);uv.push(0,0);const ce=p.length/3-1,row=seg+1;for(let i=0;i<seg;i++){ix.push(ce,i+1,i);for(let j=0;j<2;j++){const k=j*row+i;ix.push(k,k+1,k+row,k+1,k+row+1,k+row)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);
  const pm=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:uniforms(),vertexShader:GLSL+`varying vec2 vU; varying vec3 vW; varying float vR; void main(){${bobV} vU=uv;vR=hash21(o);vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:GLSL+`varying vec2 vU; varying vec3 vW; varying float vR; void main(){ float r=length(vU),a=atan(vU.y,vU.x),s=smoothstep(.35,.6,treeShade(vW)); vec3 lit=mix(vec3(.45,.74,.30),vec3(.36,.68,.36),vR),mid=vec3(.20,.53,.31),sh=vec3(.09,.36,.29);
      float b=vnoise(vW.xz*5.)-.5, k=dot(normalize(vU+1e-4),normalize(vec2(-.6,.45)))*r+b*.55; vec3 c=mix(mid,lit,smoothstep(-.42,-.34,k)); c=mix(c,vec3(.72,.90,.46),smoothstep(.62,.70,k)*.8);
      float near=smoothstep(22.,9.,distance(vW,cameraPosition)), v=abs(fract(a/6.2832*13.+.5)-.5)*r*6.2832/13.; c=mix(c,c*1.22+.02,smoothstep(.028,.012,v)*smoothstep(.95,.7,r)*smoothstep(.05,.2,r)*.6*near);
      c=mix(c,vec3(.80,.92,.55),smoothstep(.90,.94,r)*.55); if(gl_FrontFacing==false)c=mix(vec3(.62,.36,.36),vec3(.42,.52,.36),.5+b); c=mix(c,mix(sh,c,.4),(1.-s)*.8);
      gl_FragColor=vec4(aerial(softlight(c,vec3(0.,1.,0.),lamps(vW,vec3(0.,1.,0.))),distance(vW,cameraPosition)),1.);
      #include <colorspace_fragment>
    }`});
  const im=new THREE.InstancedMesh(g,pm,pads.length),M=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler();pads.forEach((o,i)=>{E.set(0,r()*TAU,0);im.setMatrixAt(i,M.compose(new THREE.Vector3(o.x,.018+(i%3)*.006,o.z),Q.setFromEuler(E),new THREE.Vector3(o.s,o.s,o.s*r.range(.9,1))))});im.name='lily-pads';im.frustumCulled=false;
  // bloom: three whorls of cupped pointed petals round a gold heart
  const B=new Plants(4000),pet=t=>Math.pow(Math.sin(Math.PI*Math.pow(clamp(t*.9+.1),.8)),.8)*(1-smooth(.82,1,t)*.55),sw=[0,0,0,0];
  for(const [n,el,len,w,a0,c0,c1] of [[8,.28,.21,.10,0,'#f6b4cb','#fff3f4'],[8,.72,.19,.095,.39,'#f3a3c0','#ffe6ec'],[6,1.12,.15,.08,.15,'#ef93b5','#fbd3df']])for(let i=0;i<n;i++)B.ribbon({x:Math.cos(a0+i/n*TAU)*.02,y:.02,z:Math.sin(a0+i/n*TAU)*.02,az:a0+i/n*TAU+r.range(-.08,.08),el:el+r.range(-.06,.06),curl:.55,len:len*r.range(.93,1.06),w,seg:q>.7?5:3,shape:pet,c0:col(c0),c1:col(c1),cup:.45,mid:t=>smooth(.0,.75,t),sway:sw});
  B.lathe(0,.03,0,[[.035,0],[.045,.035],[.02,.05]],8,col('#ffe08a'),col('#f0b04e'),sw);
  const bg=B.mesh('x').geometry,bm=new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexColors:true,uniforms:uniforms(),vertexShader:GLSL+`varying vec3 vC,vN,vW; void main(){${bobV} vC=color;vN=mat3(instanceMatrix)*normal;vW=w;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
    fragmentShader:GLSL+`varying vec3 vC,vN,vW; void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);float l=dot(n,uSun),s=treeShade(vW);vec3 c=vC*mix(vec3(.84,.80,.97),vec3(1.03),smoothstep(-.02,.12,l));c=mix(c*vec3(.72,.82,1.),c,smoothstep(.35,.6,s));gl_FragColor=vec4(aerial(relight(c,vW,n),distance(vW,cameraPosition)),1.);
      #include <colorspace_fragment>
    }`});
  const ib=new THREE.InstancedMesh(bg,bm,blooms.length);blooms.forEach((o,i)=>{E.set(r.range(.05,.25),r()*TAU,r.range(-.12,.12));ib.setMatrixAt(i,M.compose(new THREE.Vector3(o.x,.03,o.z),Q.setFromEuler(E),new THREE.Vector3(o.s,o.s,o.s)))});ib.name='lily-blooms';ib.frustumCulled=false;
  G.add(im,ib);G.name='lilies';return G }
const LAYOUTrockHit=(x,z,s)=>layout().rocks.some(o=>Math.hypot(o.x-x,o.z-z)<o.w*.6+s*.8);

// ---------------------------------------------------------------- fence
export function fence(){ const r=rng(77),list=[],A=[-21.5,-15.8],B=[-12.9,-11.6],n=7,posts=[];
  const beam=(a,b,w,h,c)=>{const g=new THREE.BoxGeometry(1,1,1,6,1,1),d=b.clone().sub(a),L=d.length(),p=g.attributes.position,ph=r()*20;g.translate(.5,0,0);for(let i=0;i<p.count;i++){const t=p.getX(i),k=1+(noise(t*3+ph,ph)-.5)*.5;p.setXYZ(i,t*L,p.getY(i)*h*k-Math.sin(t*Math.PI)*L*.018+(noise(t*4+ph,3)-.5)*.05,p.getZ(i)*w*k+(noise(t*3,ph)-.5)*.05)}g.computeVertexNormals();const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1,0,0),d.normalize());g.applyQuaternion(q);g.translate(a.x,a.y,a.z);g.deleteAttribute('uv');list.push(tinted(g,c))};
  for(let i=0;i<n;i++){const t=(i+r.range(-.16,.16))/(n-1),x=lerp(A[0],B[0],t),z=lerp(A[1],B[1],t)+Math.sin(t*4)*.5,y=groundY(x,z),h=r.range(.95,1.2),lx=r.range(-.09,.09),lz=r.range(-.1,.1);posts.push({x,z,y,h,lx,lz});
    const g=new THREE.CylinderGeometry(.062,.085,h+.3,7,4),p=g.attributes.position,ph=r()*30;for(let k=0;k<p.count;k++){const yy=p.getY(k),a=Math.atan2(p.getZ(k),p.getX(k)),w=1+(noise(a*1.3+ph,yy*2)-.5)*.45;p.setX(k,p.getX(k)*w+yy*lx);p.setZ(k,p.getZ(k)*w+yy*lz);if(yy>h*.5)p.setY(k,yy+p.getX(k)*.7)}g.computeVertexNormals();g.translate(x,y+h/2-.15,z);g.deleteAttribute('uv');list.push(tinted(g,r.pick(['#ffffff','#f1ece6','#fff4e2'])))}
  for(let i=0;i<n-1;i++)for(const [k,hh] of [[0,.36],[1,.78]]){ if(i===4&&k===1)continue; const a=posts[i],b=posts[i+1],e=()=>r.range(-.06,.06),drop=i===2&&k===1?-.42:0;const p=new THREE.Vector3(a.x,a.y+hh+e(),a.z+.07),s=new THREE.Vector3(b.x,b.y+hh+e()+drop,b.z+.07),d=s.clone().sub(p).multiplyScalar(.05);beam(p.sub(d),s.add(d),.055,.095,r.pick(['#ffffff','#efe7df','#fff2dc']))}
  const g=merge(list),m=new THREE.Mesh(g,painted({hi:'#fbeed6',lit:'#e2ccad',mid:'#ad9789',shade:'#77788f',brush:5,vertexColors:true}));m.name='fence';return m }

// everything together; the teal sheet only stands in for the real water
export function demo(q=1,water=1,shade=0){ const t0=performance.now(),T=[],g=new THREE.Group(),add=(n,f)=>{const t=performance.now();g.add(f(q));T.push(n+' '+(performance.now()-t|0))};
  add('field',()=>(field(),new THREE.Group()));add('terrain',terrain);add('grass',grass);add('rocks',rocks);add('flowers',flowers);add('lilies',lilies);add('fence',fence);
  if(water){const w=new THREE.Mesh(new THREE.PlaneGeometry(96,88).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#6fc9c9',transparent:true,opacity:.5}));w.position.set(0,0,-20);g.add(w)}
  if(shade){const c=document.createElement('canvas');c.width=512;c.height=470;const x=c.getContext('2d'),r=rng(5);x.fillStyle='#fff';x.fillRect(0,0,512,470);x.fillStyle='#000';for(const [a,b,R] of [[-11,3,5],[12,8,5],[-16,-14,4],[16,-6,4]])for(let i=0;i<260;i++){const A=r()*TAU,d=R*Math.sqrt(r()),s=r.range(.15,.6);x.beginPath();x.ellipse((a+Math.cos(A)*d+48)*5.33,(b+Math.sin(A)*d+64)*5.33,s*5.33,s*3.6,A,0,TAU);x.fill()}
    const t=new THREE.CanvasTexture(c);t.flipY=false;U.shade.value=t;U.shadeOn.value=1}
  console.log('build ms',performance.now()-t0|0,T.join(', '));let tri=[];g.traverse(o=>{if(o.isMesh){const ge=o.geometry;tri.push(o.name+' '+Math.round((ge.index?ge.index.count:ge.attributes.position.count)/3*(ge.instanceCount>0&&isFinite(ge.instanceCount)?ge.instanceCount:o.count||1)))}});console.log(tri.join(', '));return g }
