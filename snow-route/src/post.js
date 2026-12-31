// The camera: ambient occlusion and bounced light, reflections, temporal anti-aliasing, depth of field, motion blur, bloom, grade, grain
import * as THREE from 'three';
import {pass,mrt,output,normalView,velocity,metalness,roughness,diffuseColor,vec2,vec3,vec4,float,uniform,mix,screenUV,packNormalToRGB,unpackRGBToNormal,sample,smoothstep,dot,length,renderOutput,fract,sin,time,screenCoordinate,max,min,clamp,interleavedGradientNoise,convertToTexture,pow,luminance,Fn,saturation} from 'three/tsl';
import {ao} from 'three/addons/tsl/display/GTAONode.js';import {ssgi} from 'three/addons/tsl/display/SSGINode.js';import {ssr} from 'three/addons/tsl/display/SSRNode.js';import {traa} from 'three/addons/tsl/display/TRAANode.js';import {dof} from 'three/addons/tsl/display/DepthOfFieldNode.js';import {bloom} from 'three/addons/tsl/display/BloomNode.js';import {motionBlur} from 'three/addons/tsl/display/MotionBlur.js';import {fxaa} from 'three/addons/tsl/display/FXAANode.js';
export const P={focus:uniform(18),range:uniform(16),bokeh:uniform(.45),blur:uniform(.55),grain:uniform(.035),vignette:uniform(.32),bloom:uniform(.16),aoK:uniform(1),gi:uniform(3),exposure:uniform(1)};
export function buildPost(renderer,scene,camera,q,on){
  const pipe=new THREE.RenderPipeline(renderer),sp=pass(scene,camera,q.ao||q.taa?{}:{samples:4}),full=q.ao||q.taa;pipe.outputColorTransform=false;
  if(full){const o={output,velocity};if(q.ao||q.ssr||q.gi)o.normal=packNormalToRGB(normalView);if(q.ssr)o.mr=vec2(metalness,roughness);if(q.gi)o.diffuseColor=diffuseColor;const mm=mrt(o),bm=new THREE.BlendMode(THREE.NormalBlending);for(const k of Object.keys(o))if(k!=='output')mm.setBlendMode(k,bm);sp.setMRT(mm);if(o.normal)sp.getTexture('normal').type=THREE.UnsignedByteType;if(q.ssr)sp.getTexture('mr').type=THREE.UnsignedByteType;if(q.gi)sp.getTexture('diffuseColor').type=THREE.UnsignedByteType}
  const colr=sp.getTextureNode('output'),depth=sp.getTextureNode('depth'),nodes={sp};let c=colr;
  if(full){const vel=sp.getTextureNode('velocity'),nt=q.ao||q.ssr||q.gi?sp.getTextureNode('normal'):null,nrm=nt?sample(u=>unpackRGBToNormal(nt.sample(u))):null;
    if(q.gi){const g=ssgi(colr,depth,nrm,camera);g.sliceCount.value=1;g.stepCount.value=10;g.resolutionScale=.5;g.radius.value=5;g.expFactor.value=1.8;g.thickness.value=.6;g.giIntensity.value=1;g.aoIntensity.value=1.15;nodes.gi=g;const t=g.getAONode?null:g;const a=t?t.a:g.getAONode().r,b=t?t.rgb:g.getGINode().rgb,dc=sp.getTextureNode('diffuseColor');c=vec4(colr.rgb.mul(mix(float(1),a,P.aoK)).add(dc.rgb.mul(b).mul(P.gi).mul(.35)),colr.a)}
    else if(q.ao){const a=ao(depth,nrm,camera);a.resolutionScale=q.aoScale;a.radius.value=.55;a.distanceExponent.value=1.4;a.thickness.value=1.2;a.scale.value=1.25;a.samples.value=q.aoSamples;nodes.ao=a;const lum=clamp(luminance(colr.rgb),0,1);c=vec4(colr.rgb.mul(mix(float(1),a.getTextureNode().r,P.aoK.mul(lum.mul(.22).oneMinus()))),colr.a)}
    if(q.ssr){const mr=sp.getTextureNode('mr'),r=ssr(colr,depth,nrm,{metalnessNode:mr.r,roughnessNode:mr.g,reflectNonMetals:true});r.resolutionScale=.5;r.maxDistance.value=26;r.thickness.value=.35;r.quality.value=.35;nodes.ssr=r;const rough=mr.g,view=sp.getViewZNode(),V=screenUV.sub(.5),n=nrm.sample(screenUV),fr=pow(clamp(float(1).sub(max(n.z,0)),0,1),4).mul(.82).add(.05),k=smoothstep(.42,.10,rough).mul(fr).mul(step01(mr.r));const s=r;c=vec4(mix(c.rgb,s.rgb.div(max(s.a,.001)),s.a.mul(k)),c.a)}
    if(q.taa){const t=traa(c,depth,vel,camera);t.useSubpixelCorrection=false;nodes.taa=t;c=t}
    if(on.dof&&q.dof){c=dof(c,sp.getViewZNode(),P.focus,P.range,P.bokeh)}
    if(on.blur&&q.blur){c=motionBlur(convertToTexture(c),vel.xy.mul(P.blur).clamp(-.035,.035),q.blur)}
  }else c=fxaa?colr:colr;
  // crisp edges again after the smoothing: lift each pixel away from its neighbours, never past them
  if(q.sharp){const t=convertToTexture(c),px=vec2(1).div(vec2(t.size?.()??vec2(1280,720))),at=(x,y)=>t.sample(screenUV.add(px.mul(vec2(x,y)))).rgb,m=t.sample(screenUV),a=at(1,0),b=at(-1,0),e=at(0,1),f=at(0,-1),lo=min(m.rgb,min(min(a,b),min(e,f))),hi=max(m.rgb,max(max(a,b),max(e,f)));c=vec4(clamp(m.rgb.add(m.rgb.mul(4).sub(a).sub(b).sub(e).sub(f).mul(q.sharp)),lo.mul(.94),hi.mul(1.06)),m.a)}
  if(q.bloom){const b=bloom(c,1,.55,1.15);nodes.bloom=b;c=c.add(b.mul(P.bloom))}
  // lens and film
  const d=screenUV.sub(.5),v=float(1).sub(dot(d,d).mul(P.vignette).mul(1.7));let f=vec3(c.rgb).mul(v).mul(P.exposure);
  f=renderOutput(vec4(f,1),q.tone??THREE.AgXToneMapping,THREE.SRGBColorSpace).rgb;
  f=saturation(f,float(1.16));f=mix(f,f.mul(f).mul(f.mul(-2).add(3)),.30); // a little contrast and colour back after AgX
  const g=fract(sin(dot(screenCoordinate.xy.add(fract(time.mul(7.13)).mul(419)),vec2(12.9898,78.233))).mul(43758.5453)).sub(.5);f=f.add(g.mul(on.grain?P.grain:0).mul(luminance(f).oneMinus().mul(.75).add(.4)));
  pipe.outputNode=vec4(f,1);pipe.nodes=nodes;return pipe}
const step01=m=>smoothstep(.9,.5,m);
export const TIERS={
  low:{scale:.85,shadow:1024,cascades:2,shadowFar:70,ao:false,taa:false,bloom:false,dof:false,blur:0,ssr:false,gi:false,flakes:2500,near:.6},
  medium:{scale:.88,sharp:.22,shadow:1536,cascades:3,shadowFar:120,ao:true,aoScale:.5,aoSamples:8,taa:true,bloom:true,dof:false,blur:6,ssr:false,gi:false,flakes:6000,near:.8},
  high:{scale:1,sharp:.22,shadow:2048,cascades:3,shadowFar:160,ao:true,aoScale:.5,aoSamples:12,taa:true,bloom:true,dof:true,blur:8,ssr:true,gi:false,flakes:9000,near:1},
  ultra:{scale:1,sharp:.22,shadow:2048,cascades:4,shadowFar:220,ao:true,aoScale:1,aoSamples:16,taa:true,bloom:true,dof:true,blur:12,ssr:true,gi:true,flakes:14000,near:1.4}};
