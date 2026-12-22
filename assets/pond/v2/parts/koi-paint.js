/* The paint the flying koi is made with: four gouache tones lit by the same sun as the garden. */
import { THREE, U } from '../kit.js';
export const TAU=Math.PI*2, V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z), C=c=>new THREE.Color(c);
export const sm=o=>new THREE.ShaderMaterial(o), OUTFRAG=`
#include <colorspace_fragment>
`;
export const uni={ uTime:{value:0}, uNight:U.night, uTMid:U.tMid, uTHi:U.tHi, uSun:{value:V(-.46,.70,.55).normalize()} };
export const TOON=`uniform vec3 uSun,uTMid,uTHi; uniform float uTime,uNight;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
vec3 tones(vec3 b,float l){
  vec3 deep=b*vec3(.30,.46,.76)+vec3(.006,.022,.060), sh=b*vec3(.52,.72,.95)+vec3(.006,.020,.050), hi=mix(b*1.10,vec3(1.,.97,.82),.38);
  vec3 c=mix(deep,sh,smoothstep(.27,.33,l)); c=mix(c,b,smoothstep(.50,.55,l)); return mix(c,hi,smoothstep(.83,.88,l)); }
`;
