// Shared world rules for the pond scene (v2). Units are metres, y is up, water surface is y=0,
// the visitor starts near (0,3.3,16) looking toward -z.
import * as THREE from './three.module.js';
export { THREE };
export const SUN = new THREE.Vector3(-.5,.74,.36).normalize();       // direction TOWARD the sun (upper left, slightly behind the viewer)
export const PAL = {                                                   // light, airy Ghibli daytime. Shadows are cool teal/blue, never grey or black
  leafHi:'#e2f58e', leafLit:'#a9d968', leafMid:'#63b266', leafShade:'#2f7f6c', leafDeep:'#1f5f63',
  grassHi:'#e6f59b', grassLit:'#b5de76', grassMid:'#7cc06c', grassShade:'#3f9272',
  rockHi:'#fff4dc', rockLit:'#dcd6c6', rockMid:'#a3adb0', rockShade:'#62788a', moss:'#8fc65c',
  bark:'#8a6f5c', barkLit:'#c9a581', barkShade:'#4d4f5c',
  sakuraHi:'#fff0f3', sakuraLit:'#fbcfdc', sakuraMid:'#f0a3be', sakuraShade:'#b981b4',
  timber:'#a86b4c', timberLit:'#dca070', timberShade:'#5d4a55', vermilion:'#e0664b', vermilionLit:'#ff9a72', vermilionShade:'#97435a',
  thatch:'#c8a874', thatchLit:'#efd79b', thatchShade:'#7a7076',
  skyTop:'#2f86d8', skyMid:'#6fbdf0', skyLow:'#c8eef6', haze:'#cfeaf2',
  cloudHi:'#fffdf4', cloudLit:'#f3f7fb', cloudMid:'#c4dcf0', cloudShade:'#8fb2dc', cloudDeep:'#6f93c9',
};
export const rng = seed => { let s=(seed*2654435761)>>>0||1; const f=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}; f.range=(a,b)=>a+(b-a)*f(); f.pick=a=>a[(f()*a.length)|0]; return f };
export const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, smooth=(a,b,v)=>{v=clamp((v-a)/(b-a));return v*v*(3-2*v)};
const h2=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)};
// remembers the four corners of the squares it was last asked about: same answers, a quarter of the time
const NK=new Float64Array(4096).fill(NaN), NV=new Float64Array(16384);
export const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),k=i*67108864+j,s=(i*73^j*179)&4095,o=s*4;let f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);if(NK[s]!==k){NK[s]=k;NV[o]=h2(i,j);NV[o+1]=h2(i+1,j);NV[o+2]=h2(i,j+1);NV[o+3]=h2(i+1,j+1)}const a=NV[o],c=NV[o+2],p=a+(NV[o+1]-a)*f;return p+(c+(NV[o+3]-c)*f-p)*g};
export const fbm=(x,y)=>noise(x,y)*.55+noise(x*2.1+3,y*2.1+7)*.3+noise(x*4.3+11,y*4.3+5)*.15;

// signed distance-ish to the shoreline: < 0 is water. A pond (about x -9..9, z -6..9.5) that narrows under the
// bridge at z=-8 (channel about 7 m wide) and winds back as a stream toward the valley.
export const streamX=z=>z>-8?0:Math.sin((z+8)*.085)*6*smooth(-8,-22,z);
export function shore(x,z){
  const wob=(fbm(x*.35+20,z*.35+9)-.5)*2.6;
  const pond=(Math.hypot(x/9.6,(z-1.5)/8)-1)*8+wob, hw=lerp(3.4,2.3,smooth(-10,-34,z));
  const ch=z<-2?Math.abs(x-streamX(z))-hw+wob*.45:99;
  const k=1.6, h=clamp(.5+.5*(ch-pond)/k); return lerp(ch,pond,h)-k*h*(1-h);
}
// terrain height. Flat lawn near the water, gentle rolls, rising toward the sides. Valid for x -48..48, z -64..24
export function groundY(x,z){
  const s=shore(x,z); if(s<0) return -.12-1.5*smooth(0,3.4,-s);
  const side=Math.max(0,Math.abs(x)-13);
  return -.12+.5*smooth(0,1.1,s)+smooth(1.5,12,s)*((fbm(x*.09+4,z*.09+2)-.35)*1.7)+Math.pow(side,1.25)*.13;
}

// --- shared uniforms (the engine animates them)
export const U = { time:{value:0}, wind:{value:1}, sun:{value:SUN}, haze:{value:new THREE.Color(PAL.haze)},
  hazeRange:{value:new THREE.Vector2(26,190)}, shade:{value:null}, shadeOn:{value:0}, fade:{value:1}, night:{value:0} };   // night: 0 = day, 1 = full night
// The hour. parts/night.js fills these from U.night: how painted daylight colours turn at dusk and by moonlight, where the
// key light stands, the lamps that come on, and the tones of the clouds. At night=0 every function below returns its input.
export const LAMPS = 7;
Object.assign(U,{ tSh:{value:new THREE.Color(1,1,1)}, tMid:{value:new THREE.Color(1,1,1)}, tHi:{value:new THREE.Color(1,1,1)}, tLift:{value:new THREE.Color(0,0,0)}, key:{value:new THREE.Vector4(-.3,.3,-.9,0)},
  cl0:{value:new THREE.Color()}, cl1:{value:new THREE.Color()}, cl2:{value:new THREE.Color()}, cl3:{value:new THREE.Color()}, clW:{value:0}, cast:{value:new THREE.Color(1,1,1)}, ray:{value:new THREE.Vector3(1,1,1)}, rayK:{value:0}, shadeBox:{value:new THREE.Vector4(-48,-64,96,88)},   // cast: the colour of shade by day; ray: the light of the sun's rays; shadeBox: the ground the shade picture covers
  lamp:{value:Array.from({length:LAMPS},()=>new THREE.Vector4(0,-99,0,1))}, lampC:{value:Array.from({length:LAMPS},()=>new THREE.Vector3())} });
// GLSL shared by every material. aerial(): distance haze. treeShade(): 0..1 sunlight after tree shadows (dappled).
export const GLSL = `
uniform float uTime,uWind,uShadeOn,uFade,uNight; uniform vec3 uSun,uHaze; uniform vec2 uHazeRange; uniform sampler2D uShade; uniform vec3 uCast; uniform vec4 uShadeBox;
vec3 shady(vec3 c,float s){return c*mix(uCast,vec3(1.),smoothstep(.15,.75,s));}
float dapple(vec3 w){vec2 uv=(w.xz-uShadeBox.xy)/uShadeBox.zw;return uCast.r>=.99||uShadeOn<.5?1.:texture2D(uShade,clamp(uv,0.,1.)).g;}
float hash21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
uniform sampler2D uNz; float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(uNz,(i+f+.5)*.00390625).r;}
float fbm2(vec2 p){return vnoise(p)*.55+vnoise(p*2.1+3.)*.3+vnoise(p*4.3+7.)*.15;}
vec3 aerial(vec3 c,float dist){float h=smoothstep(uHazeRange.x,uHazeRange.y,dist);c=mix(c,mix(c,vec3(dot(c,vec3(.3,.5,.2))),.25),h);return mix(c,uHaze,h*.82);}
uniform vec3 uTSh,uTMid,uTHi,uTLift,uCl0,uCl1,uCl2,uCl3; uniform vec4 uKey; uniform float uClW; uniform vec4 uLamp[7]; uniform vec3 uLampC[7];
vec3 lamps(vec3 w,vec3 n){ vec3 s=vec3(0.); if(uNight<.2||w.x<-10.6||w.y>12.5||w.z<-59.||w.z>20.)return s; for(int i=0;i<7;i++){ vec3 d=uLamp[i].xyz-w; float q=dot(d,d)*uLamp[i].w; if(q<7.)s+=uLampC[i]*exp(-q*.95)*(1.-q/7.)*clamp(dot(n,d)*inversesqrt(dot(d,d)+.05)*.62+.5,0.,1.); } return s; }
vec3 toned(vec3 c){ float L=dot(c,vec3(.3,.55,.15)); vec3 t=mix(uTSh,uTMid,smoothstep(.02,.26,L)); return c*mix(t,uTHi,smoothstep(.30,.86,L))+uTLift; }
vec3 relight(vec3 c,vec3 w,vec3 n,vec3 warm){ if(uNight<=0.)return toned(c); vec3 o=toned(c); float k=dot(n,uKey.xyz); o*=1.+uKey.w*(smoothstep(-.5,.75,k)-.45);
  if(k>0.&&uKey.w>0.){float r=1.-abs(dot(n,normalize(cameraPosition-w))); o+=uTHi*(r*r*r*smoothstep(.0,.6,k)*uKey.w*.16);} return o+c*warm; }
vec3 softlight(vec3 c,vec3 n,vec3 warm){ if(uNight<=0.)return toned(c); return toned(c)*(1.+uKey.w*(smoothstep(-.5,.75,dot(n,uKey.xyz))-.45))+c*warm; }   // relight without the silver rim: leaves and open ground
vec3 relight(vec3 c,vec3 w,vec3 n){ return relight(c,w,n,lamps(w,n)); }
vec3 cloudHour(vec3 c,float near){ if(uClW<=0.)return c; float L=dot(c,vec3(.3,.5,.2)); vec3 r=mix(uCl0,uCl1,smoothstep(.44,.66,L)); r=mix(r,uCl2,smoothstep(.66,.86,L)); r=mix(r,uCl3,smoothstep(.86,.97,L)); return mix(c,r*(1.+near*smoothstep(.5,.95,L)),uClW); }
float treeShade(vec3 w){if(uShadeOn<.5)return 1.;vec2 p=w.xz-uSun.xz/uSun.y*w.y;vec2 uv=(p-uShadeBox.xy)/uShadeBox.zw;if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.)return 1.;return texture2D(uShade,uv).r;}
`;
// One big mesh cut into square patches that share its points, so patches outside the picture are skipped. pad = how far the wind can carry it
export function patches(mesh,cell=14,pad=.6){ const g=mesh.geometry,p=g.attributes.position.array,n=g.index?g.index.count:p.length/3,at=g.index?i=>g.index.array[i]:i=>i,C=new Map(),G=new THREE.Group(); G.name=mesh.name;
  for(let i=0;i<n;i+=3){const a=at(i),k=Math.floor(p[a*3]/cell)+'_'+Math.floor(p[a*3+2]/cell);let c=C.get(k);if(!c)C.set(k,c={i:[],b:new THREE.Box3()});for(let j=0;j<3;j++){const v=at(i+j);c.i.push(v);c.b.expandByPoint(new THREE.Vector3(p[v*3],p[v*3+1],p[v*3+2]))}}
  for(const c of C.values()){const h=new THREE.BufferGeometry();for(const k in g.attributes)h.setAttribute(k,g.attributes[k]);h.setIndex(c.i);c.b.expandByScalar(pad);h.boundingBox=c.b;h.boundingSphere=c.b.getBoundingSphere(new THREE.Sphere());const m=new THREE.Mesh(h,mesh.material);m.name=mesh.name;G.add(m)} return G }
// the brush noise, worked out once and looked up from then on (it is asked for many times for every dot of every picture). The same numbers as hash21 gives, for -128..127
const F1=Math.fround, fr1=v=>F1(v-Math.floor(v)), hash=(x,y)=>{ x=fr1(F1(x*F1(123.34)));y=fr1(F1(y*F1(345.45))); const d=F1(x*F1(x+F1(34.345))+y*F1(y+F1(34.345))); return fr1(F1(F1(x+d)*F1(y+d))) };
const nz=()=>{ const n=256,a=new Uint16Array(n*n); for(let j=0;j<n;j++)for(let i=0;i<n;i++)a[j*n+i]=THREE.DataUtils.toHalfFloat(hash(i<128?i:i-n,j<128?j:j-n)); const t=new THREE.DataTexture(a,n,n,THREE.RedFormat,THREE.HalfFloatType); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.minFilter=t.magFilter=THREE.LinearFilter; t.needsUpdate=true; return t };
U.nz={value:typeof document==='undefined'?null:nz()};
export const uniforms = (extra={}) => Object.assign({uNz:U.nz,uTime:U.time,uWind:U.wind,uSun:U.sun,uHaze:U.haze,uHazeRange:U.hazeRange,uShade:U.shade,uShadeOn:U.shadeOn,uCast:U.cast,uShadeBox:U.shadeBox,uFade:U.fade,uNight:U.night,uTSh:U.tSh,uTMid:U.tMid,uTHi:U.tHi,uTLift:U.tLift,uKey:U.key,uCl0:U.cl0,uCl1:U.cl1,uCl2:U.cl2,uCl3:U.cl3,uClW:U.clW,uLamp:U.lamp,uLampC:U.lampC}, extra);
const C=c=>({value:new THREE.Color(c)});
// Painted material for solid things (rock, wood, walls, terrain): flat gouache tones with slightly wobbly brushed edges.
// opts: {hi,lit,mid,shade, brush=scale of brush texture, soft=edge softness, moss=color (settles on upward faces), mossAmt, vertexColors, side, receive=true}
// Works with InstancedMesh. vertexColors multiply the result.
export function painted(o){
  return new THREE.ShaderMaterial({ side:o.side??THREE.FrontSide, vertexColors:!!o.vertexColors,
    uniforms:uniforms({cHi:C(o.hi||o.lit),cLit:C(o.lit),cMid:C(o.mid),cSh:C(o.shade),cMoss:C(o.moss||'#8fc65c'),uMoss:{value:o.moss?(o.mossAmt??.6):0},uBrush:{value:o.brush??2.2},uSoft:{value:o.soft??.05},uRec:{value:o.receive===false?0:1}}),
    vertexShader:`varying vec3 vN,vW; varying vec3 vC; void main(){ vec4 p=vec4(position,1.); vec3 n=normal;
      #ifdef USE_INSTANCING
      p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
      #endif
      vC=vec3(1.);
      #ifdef USE_COLOR
      vC=color;
      #endif
      #ifdef USE_INSTANCING_COLOR
      vC*=instanceColor;
      #endif
      vec4 w=modelMatrix*p; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:GLSL+`uniform vec3 cHi,cLit,cMid,cSh,cMoss; uniform float uMoss,uBrush,uSoft,uRec; varying vec3 vN,vW,vC;
      void main(){ vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); vec3 a=abs(n); vec2 q=a.y>a.x&&a.y>a.z?vW.xz:(a.x>a.z?vW.zy:vW.xy);
        float b=fbm2(q*uBrush)-.5, b2=vnoise(q*uBrush*vec2(1.6,6.))-.5;
        float l=dot(n,uSun)*.5+.5; l+=b*.22+b2*.08; float s=uRec>.5?treeShade(vW):1.;
        vec3 c=mix(cSh,cMid,smoothstep(.42-uSoft,.42+uSoft,l)); c=mix(c,cLit,smoothstep(.64-uSoft,.64+uSoft,l)*mix(.25,1.,s)); c=mix(c,cHi,smoothstep(.86-uSoft,.86+uSoft,l)*s);
        c=mix(c,c*vec3(.90,1.02,1.10),(1.-smoothstep(.2,.55,l))*.5); c*=1.+b*.10;
        float m=smoothstep(.45,.75,n.y+b*1.1)*uMoss; c=mix(c,mix(cMoss*vec3(.62,.86,.82),cMoss,smoothstep(.5,.75,l)*s),m);
        gl_FragColor=vec4(aerial(relight(shady(c*vC,s),vW,n),distance(vW,cameraPosition)),1.);
        #include <colorspace_fragment>
      }` });
}
// merge many geometries (position, normal, optional color) into one; small helper so parts need no addons
export function merge(list){ let n=0; const names=Object.keys(list[0].attributes); list=list.map(g=>g.index?g.toNonIndexed():g); for(const g of list)n+=g.attributes.position.count; const out=new THREE.BufferGeometry();
  for(const k of names){const s=list[0].attributes[k].itemSize,a=new Float32Array(n*s);let o=0;for(const g of list){a.set(g.attributes[k].array,o);o+=g.attributes[k].array.length}out.setAttribute(k,new THREE.BufferAttribute(a,s))} return out }
export function tinted(g,color){ const c=new THREE.Color(color),n=g.attributes.position.count,a=new Float32Array(n*3); for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3); g.setAttribute('color',new THREE.BufferAttribute(a,3)); return g }
export const canvasTex=(c,o={})=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;Object.assign(t,o);return t};
