// Sky, sun and weather. Photographed skies by day, a painted one at dusk and night. The same sky lights the scene.
import * as THREE from 'three';
import {work} from './work.js';
import {CSMShadowNode} from 'three/addons/csm/CSMShadowNode.js';
import {uniform,texture,vec2,vec3,vec4,float,mix,smoothstep,normalize,positionLocal,positionWorld,cameraPosition,atan,asin,fract,Fn,pow,max,min,dot,floor,step,fog,exp,length,mrt} from 'three/tsl';
import {U,hash2,still,grain} from './env.js';
const C=(r,g,b)=>new THREE.Color(r,g,b);
// az: 0 = south (down the hill to the water), positive = west
export const PRESETS={
  clear:{name:'Clear afternoon',sky:'winter_sky',k:1.0,tint:C(1,1,1),paint:0,sunAz:38,sunEl:17,sun:C(1,.83,.62),sunI:5.2,fog:C(.56,.68,.84),fogSun:C(1,.86,.66),fogD:.000085,snow:0,wind:[.8,.3],exp:.82,lamps:0,win:.12,wet:.62,xmas:.35,bounce:1},
  flurries:{name:'Light snow',sky:'snow_field_puresky',k:1.15,tint:C(.98,1,1.05),paint:0,sunAz:30,sunEl:24,sun:C(1,.95,.88),sunI:1.1,fog:C(.66,.70,.76),fogSun:C(.80,.79,.77),fogD:.0011,snow:.42,wind:[1.4,.5],exp:.95,lamps:.25,win:.4,wet:.7,xmas:.7,bounce:.75},
  storm:{name:'Heavy snow',sky:'snow_field_2_puresky',k:1.0,tint:C(.95,.98,1.05),paint:0,sunAz:20,sunEl:30,sun:C(.9,.93,1),sunI:.35,fog:C(.60,.64,.70),fogSun:C(.64,.67,.71),fogD:.0062,snow:1,wind:[5.5,2.2],exp:1.0,lamps:.7,win:.6,wet:.55,xmas:.9,bounce:.6},
  dusk:{name:'Blue hour',sky:'winter_sky',k:.10,tint:C(.7,.72,1),paint:1,sunAz:72,sunEl:5,sun:C(1,.42,.2),sunI:.55,fog:C(.20,.23,.36),fogSun:C(.80,.40,.26),fogD:.00016,snow:.06,wind:[.7,.2],exp:1.5,lamps:.9,win:.85,wet:.72,xmas:1,bounce:.6},
  night:{name:'Night shift',sky:'snow_field_puresky',k:.012,tint:C(.6,.7,1),paint:2,sunAz:-30,sunEl:42,sun:C(.50,.62,1),sunI:.20,fog:C(.030,.036,.055),fogSun:C(.05,.055,.075),fogD:.0010,snow:.35,wind:[1.2,.5],exp:2.3,lamps:1,win:.75,wet:.8,xmas:1,bounce:.5}};
const dirOf=(az,el)=>{const a=az*Math.PI/180,e=el*Math.PI/180;return new THREE.Vector3(-Math.sin(a)*Math.cos(e),Math.sin(e),Math.cos(a)*Math.cos(e))};
export class Sky{
  constructor(renderer,scene,camera,q){Object.assign(this,{renderer,scene,camera});this.tex={};this.sunAt={};
    const u=this.u={k:uniform(1),tint:uniform(new THREE.Color(1,1,1)),rot:uniform(0),dusk:uniform(0),night:uniform(0),clampMax:uniform(60),ground:uniform(new THREE.Color(.8,.8,.8))};
    this.map=texture(new THREE.DataTexture(new Uint8Array([128,128,128,255]),1,1));this.map.value.needsUpdate=true;
    const sky=d=>{const y=max(d.y,0).mul(.80).add(.19),uv=vec2(atan(d.z,d.x).div(Math.PI*2).add(.5).add(u.rot),asin(y.clamp(-1,1)).div(Math.PI).add(.5));
      const h=min(this.map.sample(vec2(fract(uv.x),uv.y)).level(0).rgb,vec3(u.clampMax)).mul(u.k).mul(u.tint);
      const e=max(d.y,0),s=max(dot(d,U.sunDir),0),west=max(dot(normalize(vec3(d.x,0,d.z)),normalize(vec3(U.sunDir.x,0,U.sunDir.z))),0);
      let du=mix(vec3(.17,.21,.36),vec3(.030,.055,.16),pow(e,.55));du=du.add(mix(vec3(.9,.34,.14),vec3(.55,.25,.35),smoothstep(0,.28,e)).mul(pow(west,2.2)).mul(exp(e.mul(-6.5))).mul(1.15));
      const st=floor(d.mul(210)),star=step(.9975,hash2(st.xy.add(st.z.mul(1.7)))).mul(smoothstep(.1,.5,e));
      const ni=mix(vec3(.075,.058,.050),vec3(.012,.016,.030),pow(e,.45)).add(star.mul(.05).mul(u.dusk));
      return h.add(du.add(star.mul(.12)).mul(u.dusk)).add(ni.mul(u.night))};
    const m=new THREE.MeshBasicNodeMaterial({side:THREE.BackSide,depthWrite:false,fog:false});m.colorNode=sky(normalize(positionWorld.sub(cameraPosition)));still(m);
    this.dome=new THREE.Mesh(new THREE.SphereGeometry(9000,48,24),m);this.dome.frustumCulled=false;this.dome.renderOrder=-10;scene.add(this.dome);
    // the light probe: same sky above, bright snow below, so snow bounces light up into eaves and wheel arches
    const em=new THREE.MeshBasicNodeMaterial({side:THREE.BackSide,fog:false}),ed=normalize(positionLocal);em.colorNode=mix(vec3(u.ground),min(sky(ed),vec3(9)),smoothstep(-.04,.03,ed.y));this.envScene=new THREE.Scene();this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50,48,24),em));
    this.pmrem=new THREE.PMREMGenerator(renderer);
    const sun=this.sun=new THREE.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.setScalar(q.shadow);sun.shadow.bias=-.00012;sun.shadow.normalBias=.035;sun.shadow.radius=1.6;sun.shadow.camera.near=1;sun.shadow.camera.far=420;
    const csm=this.csm=new CSMShadowNode(sun,{cascades:q.cascades,maxFar:q.shadowFar,mode:'custom',lightMargin:120,customSplitsCallback:(n,near,far,out)=>{const f=n===4?[.045,.14,.40]:n===3?[.07,.26]:[.16];out.push(...f,1)}});csm.fade=true;sun.shadow.shadowNode=csm;scene.add(sun,sun.target);
    scene.fogNode=fog(mix(U.fogColor,U.fogSun,pow(max(dot(normalize(positionWorld.sub(cameraPosition)),U.sunDir),0),6)),exp(length(positionWorld.sub(cameraPosition)).mul(U.fogD).mul(exp(max(positionWorld.y,0).mul(-.0011)).mul(.8).add(.2)).negate()).oneMinus());
  }
  async load(n){if(this.tex[n])return;const {data,w,h,at}=await work('sky',n),t=new THREE.DataTexture(data,w,h,THREE.RGBAFormat,THREE.HalfFloatType);t.colorSpace=THREE.LinearSRGBColorSpace;t.wrapS=THREE.RepeatWrapping;t.minFilter=t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;this.tex[n]=t;this.sunAt[n]=at}
  async set(id){const p=PRESETS[id];await this.load(p.sky);this.id=id;this.p=p;const u=this.u,d=dirOf(p.sunAz,p.sunEl);this.map.value=this.tex[p.sky];U.sunDir.value.copy(d);
    u.rot.value=this.sunAt[p.sky]-(Math.atan2(d.z,d.x)/(Math.PI*2)+.5);u.k.value=p.k;u.tint.value.copy(p.tint);u.dusk.value=p.paint===1?1:0;u.night.value=p.paint===2?1:0;
    U.sunColor.value.copy(p.sun);U.sunI.value=p.sunI;U.fogColor.value.copy(p.fog);U.fogSun.value.copy(p.fogSun);U.fogD.value=p.fogD;U.snowing.value=p.snow;U.wind.value.set(...p.wind);U.lamps.value=p.lamps;U.windows.value=p.win;U.wet.value=p.wet;U.xmas.value=p.xmas;
    this.sun.color.copy(p.sun);this.sun.intensity=p.sunI;
    const up=Math.max(0,d.y)*p.sunI/Math.PI;u.ground.value.setRGB(p.sun.r*up*.85,p.sun.g*up*.86,p.sun.b*up*.9).add(new THREE.Color(p.fog.r*.55,p.fog.g*.58,p.fog.b*.62)).multiplyScalar(p.bounce);U.skyAmb.value.setRGB(p.fog.r,p.fog.g,p.fog.b);
    const old=this.env;this.env=this.pmrem.fromScene(this.envScene,.0,.1,200);this.scene.environment=this.env.texture;old?.dispose();return p}
  /** the near shadows are redrawn every frame; the far ones hardly change, so they take turns */
  turns(){const l=this.csm.lights;if(!l?.length)return;const n=this.tick=(this.tick||0)+1,all=n<8||this.id!==this.was;this.was=this.id;l.forEach((x,i)=>{const s=x.shadow,k=i?(i===1?2:4)+(this.lazy?1:0):1;if(!s)return;s.autoUpdate=false;if(all||n%k===(i===1?0:i===2?1:3))s.needsUpdate=true})}
  update(focus){this.turns();const d=U.sunDir.value,c=this.camera.position;this.dome.position.copy(c);this.sun.position.copy(c).addScaledVector(d,200);this.sun.target.position.copy(c);this.sun.target.updateMatrixWorld()}
}
/** Weather in North Vancouver right now, matched to the nearest preset. No key, nothing about the player is sent. */
export async function liveWeather(){const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=49.35&longitude=-123.07&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,is_day&timezone=America%2FVancouver');if(!r.ok)throw Error('weather '+r.status);const c=(await r.json()).current,w=c.weather_code,wet=w>=51,heavy=[55,65,75,82,86,95,96,99].includes(w);
  return {temp:c.temperature_2m,wind:c.wind_speed_10m,code:w,id:!c.is_day?'night':heavy?'storm':wet||c.cloud_cover>70?'flurries':'clear'}}
