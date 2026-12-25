// The colours of the day, from noon to night, for every page. parts/night.js turns them live on the homepage; the gallery sets them once, to the hour that was chosen there.
import {THREE,U,clamp,lerp,smooth} from '../kit.js'; import {NIGHT_U} from './distance.js';
const col=c=>Array.isArray(c)?new THREE.Color().setRGB(...c):new THREE.Color(c);
/* ---------- the palette through the day ---------- */
const T=[0,.27,.50,.72,1];                     // noon, golden hour, sunset, blue hour, night
export const KEYS={                                   // null = whatever the day scene already uses. Noon and golden hour take the glare off the brightest parts (tMid, tHi); cast: how shade is coloured by day
  a0:[null,'#3f88d2','#4a4fa4','#1a2f80','#081a56'], a1:[null,'#7fb9e2','#b06fae','#34529f','#0d3178'], a2:[null,'#ffe3b4','#ff9c86','#7c79bd','#125a98'], a3:[null,'#ffd694','#ffbd78','#d98fae','#1f8aa8'], a4:[null,'#ffc27c','#ffe08f','#c99ab8','#63c0bd'],
  b0:[null,'#5b96d6','#4a56a6','#1a2c78','#0a184b'], b1:[null,'#97bfe0','#8a72bd','#2d4e9c','#102f6e'], b2:[null,'#dcdcd2','#e091ac','#6673b9','#184f8c'], b3:[null,'#ffe0ac','#ffb287','#c08bbb','#2a78a0'], b4:[null,'#ffca86','#ffd995','#c092b0','#58a6b4'],
  haze:[null,'#f3dfc2','#dd9fae','#6d83c0','#2d6694'],
  mist:[null,'#f6d9b4','#e3a1a4','#7f8fc8','#3d7ba6'],
  cast:[[.48,.62,.86],[.72,.70,.84],[1,1,1],[1,1,1],[1,1,1]],
  tSh:[[.62,.72,.90],[.80,.72,.84],[.40,.33,.62],[.12,.17,.42],[.028,.085,.24]], tMid:[[.905,.91,.925],[.95,.80,.68],[.84,.52,.54],[.23,.31,.62],[.052,.155,.365]], tHi:[[.785,.795,.825],[.95,.77,.59],[1.22,.74,.54],[.44,.50,.84],[.128,.315,.625]], tLift:[[0,0,0],[.004,.002,.0],[.012,.004,.018],[.005,.010,.032],[.001,.009,.030]],
  cl0:['#a3bbe6','#a99fc8','#7f64a8','#3b478f','#1f3a7a'], cl1:['#bdd5f0','#d9b9bf','#c47ba6','#5f69b0','#33589e'], cl2:['#cadcee','#ffdcb4','#f7a58f','#9088c6','#6690cd'], cl3:['#efeee8','#fff3d3','#ffe0a4','#e3b6cb','#c4dcf8'],
  ci:[null,'#fff0d6','#ffc0a0','#b79ad0','#6f9fd4'], sun:[[1,.8,.5],[1,.74,.36],[1.10,.52,.20],[.75,.26,.26],[.2,.1,.2]],
  cShal:[null,'#c9dcc0','#cfa3a8','#5a84b6','#1f7a94'], cMid:[null,'#7cb9c4','#8c7cb2','#2f69a6','#0f5278'], cDeep:[null,'#4e93b6','#565ca4','#1b478c','#08305c'], cPeb:[null,'#f3e6c6','#dcb0b4','#6f90bd','#3d83a0'], cPeb2:[null,'#8fb0ae','#8f84ab','#3f6a9c','#1d5672'], cLight:[null,'#fff3cf','#ffc9a4','#8fa6dc','#5fb0cc'],
  foam:[[1,1,1],[1.02,.92,.78],[1.02,.68,.58],[.44,.50,.80],[.17,.37,.60]], koi:[[1,1,1],[1,.94,.84],[.86,.68,.72],[.50,.56,.80],[.38,.54,.78]],
  over:[[1,1,1],[1,.95,.86],[.95,.76,.76],[.62,.66,.90],[.50,.64,.90]],
  glint:[[1,.9,.6],[1.1,.86,.46],[1.25,.74,.36],[.8,.55,.6],[.70,.88,1]] };
export const at=(t,f)=>{ let i=0; while(i<T.length-2&&t>T[i+1])i++; f(i,clamp((t-T[i])/(T[i+1]-T[i]))) };
/* the hour that was chosen on the homepage: 0 noon, .5 sunset, 1 night. It opens at sunset until someone picks another */
export const hourNow=()=>{ let v=NaN; try{ v=parseFloat(localStorage.getItem('pond-hour')) }catch(e){} return isNaN(v)?.51:clamp(v) };
/* one colour at an hour, out of five */
export const tone=(t,k)=>{ const c=new THREE.Color(); at(t,(i,f)=>c.copy(col(k[i])).lerp(col(k[i+1]),f)); return c };
/* set everything painted to one hour and leave it there. sky: the uniforms of a sky dome. sun, moon: where they stand, [right, up] for each step ahead */
export function setHour(t,{sky,sun=[.3,.1],moon=[-.2,.3]}={}){ const put=(k,o)=>{ if(!o)return; const c=o.isColor?o:o.value, K=KEYS[k].map(v=>v===null?c.clone():col(v)); at(t,(i,f)=>c.copy(K[i]).lerp(K[i+1],f)) };
  U.night.value=t; U.clW.value=smooth(0,.16,t); if(!setHour.done){ setHour.done=true; for(const k of['cast','tSh','tMid','tHi','tLift','cl0','cl1','cl2','cl3'])put(k,U[k]); put('haze',U.haze); put('mist',NIGHT_U.mist) }
  const dir=([x,y],w)=>{ const l=1/Math.hypot(x,y,1); return [x*l,y*l,-l,w] }, a=dir(sun,smooth(.10,.30,t)*(1-smooth(.58,.74,t))), b=dir(moon,smooth(.56,.84,t)), low=a[3]*.8>b[3];
  U.key.value.set(...(low?a:b).slice(0,3),low?(a[3]*.8-b[3])*.8:(b[3]-a[3]*.8)*.85); U.key.value.y+=low?.12:.10;
  if(sky){ for(const k of['a0','a1','a2','a3','a4','b0','b1','b2','b3','b4'])put(k,sky[k]); put('ci',sky.uCi); put('sun',sky.uSunC); sky.uDayL.value=1-smooth(0,.4,t); sky.uStar.value=smooth(.56,.96,t); sky.uSunP.value.set(...a); sky.uMoonP.value.set(...b) } }
