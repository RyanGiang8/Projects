import{C,M,T as S,a,b,d,g,h,i,j,k,m,o,p,r as w,u,y}from"./three-BQa5mDAt.js";import{t as _}from"./match-CIeZdzPQ.js";var e=()=>({uL:{value:new j(0,0,1)},uLit:{value:new a},uTurn:{value:new a},uShade:{value:new a},uDeep:{value:new a},uTop:{value:new a},uHorizon:{value:new a},uViewH:{value:1},uMistW:{value:300},uBox4:{value:new M},uNight:{value:0},uEx:{value:1},uCam:{value:new j},uLand:{value:0},uAir:{value:9e4},uPxK:{value:1},uTreeR:{value:2500},uFar:{value:0},uFly:{value:new M(1e7,1e7,1e7,1e7)},uClear:{value:25},uTall:{value:1},uGrow:{value:0},uDpr:{value:1},uSpan:{value:[0,1]},tH:{value:null},tG:{value:null},tM:{value:null},tS:{value:null},uGrid:{value:new M},uDim:{value:[1,1]}});function t(e,t){e.uL.value.copy(t.dir),e.uLit.value.copy(t.lit),e.uTurn.value.copy(t.turn),e.uShade.value.copy(t.shade),e.uDeep.value.copy(t.deep),e.uTop.value.copy(t.top),e.uHorizon.value.copy(t.horizon),e.uNight.value=t.night}var c=(e,t,n,r={})=>new S({glslVersion:u,vertexShader:`precision highp float; uniform mat4 projectionMatrix, viewMatrix;
`+e,fragmentShader:t,uniforms:n,toneMapped:!1,...r});function x(e,t){let n=new i;for(let t in e)n.setAttribute(t,new w(e[t][0],e[t][1]));return t&&n.setIndex(new w(t,1)),n}function n(e,t,n){let r=new m;for(let t in e.attributes)r.setAttribute(t,e.attributes[t]);r.setIndex(e.index);for(let e in t)r.setAttribute(e,new p(t[e][0],t[e][1],t[e][2]??!1));return r.instanceCount=n,r}function v(e,t,n){let r=new y(e,t);return r.frustumCulled=!1,r.matrixAutoUpdate=!1,r.renderOrder=n,r}function r(e,t=!1){return e.magFilter=h,e.minFilter=t?g:h,e.generateMipmaps=t,e.needsUpdate=!0,e}var T=`
precision highp float; precision highp int;
uniform vec3 uL, uLit, uTurn, uShade, uDeep, uTop, uHorizon; uniform float uNight, uEx, uDpr, uViewH, uMistW, uLand, uAir; uniform vec3 uCam; uniform vec2 uSpan; uniform vec4 uBox4; /* x0,y0,x1,y1 */ uniform vec4 uFly; /* camera xy, look-at xy; very large when nobody is on the snow */
float sat(float x){ return clamp(x,0.,1.); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float noise(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
/* the land ends in mist: 1 at the edge of the survey, 0 inside. The far side of it is the sky, so no cut edge ever shows */
float mist(vec2 p){ vec2 a=min(p-uBox4.xy,uBox4.zw-p); float r=uMistW, d=min(a.x,a.y)-r*.45*max(0.,1.-max(a.x,a.y)/(r*2.4)); return 1.-smoothstep(.12,1.,d/r+(noise(p/(r*.55))-.5)*.5+(noise(p/(r*.17)+7.)-.5)*.16); }
/* the sky in one direction: warm along the horizon, deep overhead */
vec3 skyTo(vec3 d){ float z=max(d.z,0.), low=exp(-z*9.), sun=sat(dot(normalize(d.xy+1e-5),normalize(uL.xy+1e-5))*.5+.5); vec3 c=mix(uTop,uHorizon,low*(.72+.28*sun)); return mix(c,uHorizon*vec3(1.05,1.02,.98),low*low*sun*.35); }
/* the colour far land fades to: the shaded blue of the air, warming only right at the horizon */
vec3 airTo(vec3 d,float a){ return mix(mix(mix(uShade,uTop,.45)*1.05,uHorizon,.3*(1.-uNight)),skyTo(vec3(d.xy,max(d.z,.0))),smoothstep(.25,.95,a)); }
/* how much air stands between the eye and a place, 0-1. uLand is how much of the country around the hill has come in; until it has, the hill ends in mist */
float airAt(vec3 p){ float d=distance(p,uCam); return 1.-exp(-pow(d/uAir,1.5)); }
float veil(vec3 p){ return max(airAt(p),mist(p.xy)*(1.-uLand)); }
vec3 through(vec3 c,vec3 p,float a){ return mix(c,airTo(normalize(p-uCam),a),a); }
/* hardwood grows in stands, not salt and pepper; trees.ts uses the same curve */
float stand(vec2 p){ return clamp(1.+.9*(sin(p.x/130.+1.7*sin(p.y/210.))+sin(p.y/110.+1.3*sin(p.x/170.)))*.5,.1,1.8); }
/* how closely trees stand: taller canopy is denser, it thins toward the top of the hill and opens into glades; trees.ts uses the same curve */
float glade(vec2 p){ return .5+.3*sin(p.x/170.+1.9*sin(p.y/230.))*sin(p.y/150.+1.4*sin(p.x/260.))+.2*sin(p.x/61.+1.3*sin(p.y/83.))*sin(p.y/53.+1.7*sin(p.x/97.)); }
float dense(float can,float rel,vec2 p){ return clamp(smoothstep(1.,11.,can)*(1.02-.5*smoothstep(.5,1.,rel))*(.7+.3*smoothstep(.16+.22*rel,.44+.22*rel,glade(p))),0.,.97); }
/* the snow ramp: hollow, shadow, turning away, lit */
/* Standing on it, shaded snow looks whiter than it does from afar: the sky fills it. */
vec3 ramp(float t){ float on=(1.-step(9e6,uFly.x))*(1.-uNight); vec3 c=mix(mix(uDeep,uShade,on*.4),mix(uShade,uTurn,on*.55),smoothstep(0.,.28,t)); c=mix(c,uTurn,smoothstep(.24,.6,t)); return mix(c,uLit,smoothstep(.56,.95,t)); }
float lightT(vec3 N,float vis,float ao){
  float w=sat((dot(N,uL)+.25)/1.25), sh=.2+.12*N.z+.06*w;
  return clamp(mix(sh,.26+.74*w,vis)-(1.-ao)*.62,0.,1.); }
vec3 toS(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c)); }
vec4 out3(vec3 c,float a){ return vec4(toS(c),a); }
/* anything that is not snow: its own colour under the same light */
vec3 lightOn(vec3 albedo,float t){ return albedo*ramp(t)/.9; }
`,E=`
uniform highp sampler2D tH; uniform sampler2D tG, tM, tS; uniform vec4 uGrid; /* x0,y0,cell,h0 */ uniform ivec2 uDim;
vec2 gridUv(vec2 p){ return (vec2(p.x-uGrid.x,uGrid.y-p.y)/uGrid.z+.5)/vec2(uDim); }
`,D=`
/* nearest crown: offset from its middle, 0-1 height, id */
vec4 crown(vec2 p,float s){ vec2 q=p/s,i=floor(q-.5),f=q-i; float b=9.; vec2 bd=vec2(0.); float id=0.;
  for(int y=0;y<=1;y++)for(int x=0;x<=1;x++){ vec2 g=vec2(x,y),h=hash2(i+g),d=f-g-.12-.76*h; float r=dot(d,d)*(1.+.5*h.x); if(r<b){b=r;bd=d;id=h.y;} }
  return vec4(bd,sat(1.-sqrt(b)*1.62),id); }
/* woods seen from too far for single trees. Crowns are drawn no smaller than about three pixels, so it stays a texture of trees and never a flat tint */
vec3 canopy(vec2 p,float den,float rel,float elev,float share,vec2 gs,vec3 N,float vis,float ao,float cssPx){
  float s0=6.5,k=clamp(log2(max(cssPx,.05)*2.7/s0),0.,9.),k0=floor(k),kb=smoothstep(.7,1.,k-k0); vec4 c=crown(p,s0*exp2(k0)); if(kb>0.) c=mix(c,crown(p,s0*exp2(k0+1.)),kb);
  float land=lightT(N,vis,ao), has=smoothstep(-.1,.1,den-c.w)*smoothstep(.0,.16,c.z), bare=smoothstep(-.12,.12,share*stand(p)*(1.-smoothstep(600.,900.,elev))-fract(c.w*7.31));
  float ct=mix(land,lightT(normalize(vec3(c.xy*2.+gs*.5,.7)),vis,ao),.45*(1.-smoothstep(12.,90.,cssPx)*.6));
  vec3 grn=mix(vec3(.017,.074,.043),vec3(.040,.130,.072),fract(c.w*3.7)), sn=vec3(.80,.87,.92), tw=mix(vec3(.105,.112,.125),sn,.14);
  float wide=smoothstep(7.,34.,cssPx); has=mix(has,den*.62,wide*.9); bare=mix(bare,share*stand(p)*(1.-smoothstep(600.,900.,elev)),wide*.8);
  vec3 f=lightOn(mix(mix(grn,tw,bare),sn,.06+.03*wide*(1.-uNight)+.2*smoothstep(.45,1.,rel)+mix(.09,.24,uNight)*smoothstep(.5,.95,c.z)),ct), under=mix(ramp(land*(1.-.2*den)),lightOn(vec3(.045,.12,.105),land),.74*smoothstep(.3,.9,den));
  return mix(under,f,has*mix(.92,.7,bare)); }
`,O=`
${T}${E}
in vec3 grid; in vec2 chunk; uniform float uStep, uGrow, uTreeR;
out vec3 vP; out float vLift;
void main(){
  ivec2 c=min(ivec2(chunk+grid.xy*uStep),uDim-1); bool rim=c.x==0||c.y==0||c.x==uDim.x-1||c.y==uDim.y-1;
  float h=texelFetch(tH,c,0).r, can=rim?0.:texelFetch(tM,c,0).r*51.;
  vec2 xy=vec2(uGrid.x+float(c.x)*uGrid.z,uGrid.y-float(c.y)*uGrid.z);
  float far=smoothstep(uTreeR*1.,uTreeR*2.6,distance(vec3(xy,(h-uGrid.w)*uEx),uCam));
  vLift=.2*can*far*uGrow*(.8+.4*hash(vec2(c)));
  vP=vec3(xy,(h-uGrid.w)*uEx+vLift-(rim?0.:grid.z*uStep*uGrid.z*1.2));
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`,s=`
${T}${E}
uniform sampler2D tR, tP; uniform float uFar; uniform vec3 uTrees; uniform float uTreeR, uGrow, uSoft, uSpark, uHard, uMid; uniform int uLayer; uniform vec3 uSlope[7], uAspect[8];
in vec3 vP; in float vLift; out vec4 o;
${D}
uniform sampler2D fM, fS; uniform vec2 uFarBox; /* half width of the land around, 1 when it is in */
void main(){
  vec2 uv=gridUv(vP.xy); vec4 m=texture(tM,uv); vec2 g=texture(tG,uv).xy; vec4 sh=texture(tS,uv); float d=distance(vP,uCam);
  vec2 px=dFdx(vP.xy),py=dFdy(vP.xy); float mpp=max(length(px),length(py)), mp=sqrt(max(length(px)*length(py),1e-6));
  float slope=degrees(atan(length(g))), can=m.r*51., ao=mix(1.,smoothstep(.3,.98,m.b),.85);
  /* the last stretch before the edge of the survey takes on the land beyond it, so there is no line between them */
  float rimE=uLand>0.?mist(vP.xy)*uFarBox.y:0.; vec2 fuv=vec2(vP.x,-vP.y)/(uFarBox.x*2.)+.5; if(rimE>.002){ vec4 fm=texture(fM,fuv); can=mix(can,fm.r*51.*step(m.g,.01),rimE); ao=mix(ao,mix(1.,smoothstep(.3,.98,fm.b),.85),rimE); sh.rg=mix(sh.rg,texture(fS,fuv).rg,rimE); }
  /* restrained surface grain, stronger where the source is coarse; light only, never slope */
  vec2 n2=vec2(0.); float amp=(.025+.05*uSoft)*smoothstep(1500.,300.,d)+.02*uSoft;
  vec4 r=texture(tR,uv); float side=m.g*255.-128., inside=max(side,0.)/4., outside=max(-side,0.), cssPx=mp*uDpr, gap=clamp((cssPx-1.2)*3.,0.,46.), edge=clamp(textureLod(tM,uv,2.5).r*51.*.5,2.,6.), wood=smoothstep(edge*.8,edge*1.15,can+(noise(vP.xy/6.)-.5)*edge*.5*(1.-smoothstep(3.,8.,mpp)));
  if(gap>.5) wood*=smoothstep(gap*.55,gap*1.05,outside+(noise(vP.xy/(cssPx*3.))-.5)*gap*.7);
  float groom=smoothstep(.55,.95,r.w)*smoothstep(.5,3.5,inside)*(1.-wood);
  if(wood<.98&&amp>.002){ vec2 e=vec2(1.7,0.); n2+=vec2(noise(vP.xy/9.+e)-noise(vP.xy/9.-e),noise(vP.xy/9.+e.yx)-noise(vP.xy/9.-e.yx))*(1.-smoothstep(3.,9.,mpp));   n2+=vec2(noise(vP.xy/47.+e.yx)-noise(vP.xy/47.-e.yx),noise(vP.xy/47.+e)-noise(vP.xy/47.-e))*(1.-smoothstep(16.,47.,mpp)); }
  n2*=amp*(1.-.8*groom);
  float onrun=smoothstep(.5,3.5,inside)*(1.-wood), trk=0.;
  if(onrun>.01&&mpp<1.6){
    vec2 T0=normalize(r.yz+1e-5), P0=vec2(T0.y,-T0.x); float nearK=1.-smoothstep(.35,1.6,mpp), wild=onrun*(1.-groom);
    /* bumps where the run is left alone and steep */
    float mg=wild*smoothstep(17.,27.,slope)*nearK; if(mg>.01){ vec2 q=vP.xy/4.6; vec2 e2=vec2(.22,0.); float a=noise(q+e2)-noise(q-e2), b=noise(q+e2.yx)-noise(q-e2.yx); n2+=vec2(a,b)*mg*5.5/max(amp,.03)*.12; }
    /* lines left by others: contours of a slowly bending sideways measure, so each one wanders down the run */
    for(int i=0;i<3;i++){ float fi=float(i), bend=(noise(vP.xy/(17.+fi*6.)+fi*11.)-.5)*(9.+fi*5.)+(noise(vP.xy/41.+fi*5.)-.5)*14., q=(r.x+bend)/(3.7+fi*1.9)+fi*.37, id=floor(q), u=(fract(q)-.5)*(3.7+fi*1.9), gone=step(.45,hash(vec2(id,fi+3.)));
      float w=max(fwidth(u)*1.2,.05), pr=(1.-smoothstep(w,w*2.,abs(abs(u)-.16)))*gone*(1.-smoothstep(.12,.5,mpp)); pr*=smoothstep(.25,.6,noise(vP.xy/23.+id*3.1)); trk=max(trk,pr*(fwidth(q)<.5?1.:0.)); }
    trk*=onrun*mix(.55,.9,1.-groom); }
  vec2 gs=-(g+n2)*uEx*(1.+.55*smoothstep(2.,9.,cssPx)); vec3 N=normalize(vec3(gs,1.)), V=normalize(uCam-vP); float vis=sh.r, lane=0., seam=0., sheen=0.;
  if(groom>.002){
    vec2 T2=normalize(r.yz+1e-5), P2=vec2(T2.y,-T2.x); float fw=abs(dot(px,P2))+abs(dot(py,P2))+1e-4;
    /* lanes: 8 m, doubling with distance so the mowed stripe always reads */
    float k=clamp(log2(fw*4.5/8.),0.,2.), k0=floor(k), kb=smoothstep(.6,1.,k-k0);
    for(int i=0;i<2;i++){ float w=8.*exp2(k0+float(i)), a=i==0?1.-kb:kb, q=r.x/w+.25; lane+=a*clamp(sin(3.14159*q)*w/(3.14*fw)*.8,-1.,1.);
      float s=abs(fract(q)-.5); s=(.5-s)*w; seam+=a*sat(.3*(w/8.)/max(fw,.3*(w/8.)))*(1.-smoothstep(.15*(w/8.),.15*(w/8.)+max(fw,.12),s)); }
    lane*=1.-smoothstep(10.,18.,fw);
    /* ribs along the direction of travel */
    float rk=clamp(log2(fw*4.5/.3),0.,3.6), r0=floor(rk), rb=smoothstep(.5,1.,rk-r0), rib=0.;
    for(int i=0;i<2;i++){ float p=.3*exp2(r0+float(i)); rib+=(i==0?1.-rb:rb)*-sin(6.28318*r.x/p)*(1.-smoothstep(.17,.34,fw/p))*mix(.5,.8,smoothstep(0.,2.,r0+float(i))); }
    vec3 T=normalize(vec3(T2,dot(g,T2)*uEx)); N=normalize(N+vec3(P2,0.)*rib*.42*groom);
    /* the nap lies one way per lane, so the highlight alternates */
    vec3 Hh=normalize(uL+V); float a=dot(normalize(T+vec3(0.,0.,.16*lane)),Hh), b=dot(normalize(T-vec3(0.,0.,.16*lane)),Hh);
    sheen=pow(sat(1.-a*a),12.)-pow(sat(1.-b*b),12.);
  }
  /* from afar a cut run is the brightest thing on its slope */
  float t=lightT(N,vis,ao), cut=smoothstep(2.,6.,cssPx)*(1.-smoothstep(gap*.9,gap*1.3+1.,outside))*step(.5,m.g*255.); t=mix(t,min(1.,t*.6+.47),cut*.8); vec3 snow=ramp(t);
  if(mpp<5.&&wood<.98) snow*=1.-.025*(1.-groom)*(noise(vP.xy/5.)-.5)*(1.-smoothstep(1.5,5.,mpp));
  snow*=1.-trk*vec3(.20,.15,.09);
  float gl=groom*(.35+.65*vis);
  float away=uFar; /* the mowed stripe carries the opening view, where single ribs are too fine to see */
  snow*=1.+gl*(lane*mix(.026,.042,smoothstep(.2,1.5,mpp))+sheen*mix(.3,.45,away)-.05)*vec3(1.2,1.,.72); snow*=mix(vec3(1.),vec3(.68,.78,.88),groom*away*smoothstep(.55,-.55,lane)); snow*=1.-seam*.09*groom;
  if(uSpark>0.&&d<600.&&vis>.5){ vec2 c=floor(vP.xy/.4); vec2 q=hash2(c)*2.-1.; vec3 sn=normalize(N+vec3(q*.42,0.)); snow+=.5*step(.9994,dot(sn,normalize(uL+V)))*(1.-smoothstep(400.,600.,d))*vis; }
  /* rock */
  float rk=slope<34.||wood>.98?0.:smoothstep(48.,57.,slope+(noise(vP.xy/12.)-.5)*13.+(noise(vP.xy/31.)-.5)*8.)*(1.-wood); if(rk>.001) snow=mix(snow,lightOn(vec3(.158,.198,.238)*(.8+.5*noise(vP.xy/vec2(4.,7.))),t),rk*.86);
  /* frozen water */
  snow=mix(snow,snow*vec3(.80,.90,.965),smoothstep(.4,.6,m.a));
  vec3 col=snow;
  if(uLayer>0){ vec3 L; if(uLayer==1){ float a[6]=float[6](15.,25.,30.,35.,40.,45.); int k=0; for(int i=0;i<6;i++) if(slope>=a[i]) k=i+1; L=uSlope[k]; }
    else { float b=mod(degrees(atan(-g.x,-g.y))+382.5,360.); L=uAspect[int(b/45.)%8]; if(slope<4.) L=vec3(.8); }
    L=lightOn(L,.35+.6*t); col=mix(snow,L,.8); }
  /* forest skin, seen past the reach of the real trees */
  if(wood>.002){
    float far=smoothstep(uTreeR*.65,uTreeR*2.,d)*uGrow, elev=(vP.z-vLift)/uEx+uGrid.w, rel=sat((elev-uSpan.x)/(uSpan.y-uSpan.x)), den=dense(can,rel,vP.xy);
    vec3 f=canopy(vP.xy,den,rel,elev,uTrees.x,gs,N,sh.g,ao,cssPx); if(uLayer>0) f=mix(f*1.15,col,.9);
    vec3 fl=mix(snow,mix(ramp(lightT(N,sh.r*.6,ao)*.9),lightOn(vec3(.045,.12,.105),t),.5*smoothstep(.2,.9,den)),.85); if(uLayer>0) fl=mix(fl,col,.7);
    col=mix(col,mix(fl,f,far),wood);
  }
  /* floodlit runs */
  if(uNight>.01){ float p=texture(tP,uv).r*uNight*mix(1.,.15,wood); vec3 warm=vec3(1.,.82,.58)*(.62+.2*N.z+.1*dot(N,uL)+.03*lane); col=mix(col,warm,p*.72); }
  o=out3(through(col,vP,veil(vP)),1.);
}`,A=`
${T}
uniform highp sampler2D rH; uniform vec4 rGrid; /* west, north, cell, height at zero */ uniform int rN; uniform float uStep; in vec3 grid; in vec2 chunk; out vec3 vP; out float vIn;
void main(){ ivec2 c=min(ivec2(chunk+grid.xy*uStep),ivec2(rN-1)); vec2 xy=vec2(rGrid.x+float(c.x)*rGrid.z,rGrid.y-float(c.y)*rGrid.z); float h=texelFetch(rH,c,0).r;
  vec2 a=min(xy-uBox4.xy,uBox4.zw-xy); vIn=min(a.x,a.y); /* inside the survey this surface waits underneath it */
  /* the world is round, and the air bends light back a little: far summits sink below the horizon as they do in life */
  float d2=dot(xy,xy), z=(h-rGrid.w-max(0.,d2-3.6e7)*6.83e-8)*uEx-smoothstep(0.,rGrid.z,vIn)*7.; vP=vec3(xy,z-grid.z*uStep*rGrid.z*.9*uEx); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,l=`
${T}${D}
uniform sampler2D rG, rM, rS; uniform vec4 rGrid; uniform float rHalf, rHole, rFront, uTreeShare; in vec3 vP; in float vIn; out vec4 o;
void main(){
  vec2 q=abs(vP.xy); if(max(q.x,q.y)<rHole||vIn>rGrid.z*1.5) discard;
  vec2 uv=vec2(vP.x,-vP.y)/(rHalf*2.)+.5, g=texture(rG,uv).xy; vec4 m=texture(rM,uv), sh=texture(rS,uv); vec2 px=dFdx(vP.xy),py=dFdy(vP.xy); float mpp=max(length(px),length(py)), cssPx=sqrt(max(length(px)*length(py),1e-6))*uDpr;
  float slope=degrees(atan(length(g))), can=m.r*51., ao=mix(1.,smoothstep(.3,.98,m.b),.85), elev=vP.z/uEx+rGrid.w, rel=sat((elev-uSpan.x)/(uSpan.y-uSpan.x)), tone=m.g*255./128.;
  vec2 n2=vec2(0.),e=vec2(1.7,0.); n2=vec2(noise(vP.xy/47.+e.yx)-noise(vP.xy/47.-e.yx),noise(vP.xy/47.+e)-noise(vP.xy/47.-e))*(1.-smoothstep(16.,47.,mpp))*.05;
  vec2 gs=-(g+n2)*uEx*(1.+.55*smoothstep(2.,9.,cssPx)); vec3 N=normalize(vec3(gs,1.)); float t=lightT(N,sh.r,ao); vec3 snow=ramp(t); snow*=mix(1.,clamp(.72+.28*tone,.74,1.06),.75);
  float rk=smoothstep(41.,52.,slope+(noise(vP.xy/31.)-.5)*9.+(1.-tone)*7.); if(rk>.001) snow=mix(snow,lightOn(vec3(.158,.198,.238)*(.8+.5*noise(vP.xy/vec2(9.,17.))),t),rk*.72);
  snow=mix(snow,snow*vec3(.80,.90,.965),smoothstep(.35,.65,m.a));
  float wood=smoothstep(1.6,3.6,can+(noise(vP.xy/11.)-.5)*2.2*(1.-smoothstep(4.,14.,mpp))); vec3 col=snow;
  if(wood>.002){ float den=smoothstep(.5,10.,can)*(1.-.22*rel); vec3 f=canopy(vP.xy,den,rel,elev,uTreeShare,gs,N,sh.g,ao,cssPx); f*=mix(1.,clamp(tone,.6,1.6),(.55+.35*smoothstep(7.,34.,cssPx))*smoothstep(0.,4000.,-vIn)); /* no step where it meets the hill */ col=mix(snow,f,wood); }
  if(uNight>.3){ float town=smoothstep(1.25,1.6,tone)*(1.-smoothstep(3.,9.,slope))*(1.-smoothstep(.2,.5,m.a)); vec2 c=floor(vP.xy/70.); float l=step(.86,hash(c))*smoothstep(.5,.1,length(fract(vP.xy/70.)-.5)); col+=vec3(1.,.70,.40)*town*l*uNight*.8; }
  float a=max(airAt(vP),smoothstep(rFront*.55,rFront,length(vP.xy))); o=out3(through(col,vP,a),1.);
}`,f=`in vec3 position; out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`,N=`
precision highp float; uniform highp sampler2D tH; uniform sampler2D tM; uniform vec2 uDim; uniform vec4 uGrid; uniform vec3 uL; uniform float uEx, uMax, uHwLinear; in vec2 vUv; out vec4 o;
float H(vec2 g){ if(uHwLinear>.5) return texture(tH,(g+.5)/uDim).r; g=clamp(g,vec2(0.),uDim-1.001); ivec2 i=ivec2(g); vec2 f=g-vec2(i); return mix(mix(texelFetch(tH,i,0).r,texelFetch(tH,i+ivec2(1,0),0).r,f.x),mix(texelFetch(tH,i+ivec2(0,1),0).r,texelFetch(tH,i+ivec2(1,1),0).r,f.x),f.y); }
float C(vec2 g){ return textureLod(tM,(g+.5)/uDim,0.).r*51.; }
void main(){
  vec2 g=vUv*uDim-.5; float l=length(uL.xy), tn=uL.z/max(l,1e-4); vec2 dir=vec2(uL.x,-uL.y)/max(l,1e-4)/uGrid.z;
  float h0=H(g)*uEx, c0=C(g)*.8, a=1., b=1., ceil_=-50., t=uGrid.z*.6; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
  t*=1.+.5*j;
  for(int i=0;i<110;i++){
    vec2 q=g+dir*t; if(t>uMax||q.x<0.||q.y<0.||q.x>uDim.x-1.||q.y>uDim.y-1.) break;
    float h=H(q)*uEx, c=C(q)*.8, ray=t*tn, soft=2.5+t*.035;
    a=min(a,.5+(h0+ray+.6-h-c)/(2.*soft)); b=min(b,.5+(h0+c0+ray+1.5-h-c)/(2.*soft)); ceil_=max(ceil_,h-ray-h0);
    t+=max(uGrid.z*.8,t*.045);
  }
  float edge=1.; o=vec4(smoothstep(0.,1.,a),smoothstep(0.,1.,b),clamp(ceil_/64.*.5+.5,0.,1.),1.);
}`,P=`${T} uniform mat4 uBack; in vec2 vUv; out vec4 o; void main(){ vec4 q=uBack*vec4(vUv*2.-1.,1.,1.); vec3 d=normalize(q.xyz/q.w-uCam); vec3 c=skyTo(d);
  if(uNight>.6&&d.z>.05){ vec3 a=abs(d); vec2 p=(d.xy/(1.+d.z))*210., i=floor(p); vec2 h=hash2(i); float s=smoothstep(.09,.0,length(fract(p)-.2-.6*h))*step(.93,hash(i+7.)); c+=s*vec3(.55,.62,.75)*(uNight-.6)*2.5*smoothstep(.05,.3,d.z)*(.4+.6*h.x); }
  o=vec4(toS(c)+(hash(gl_FragCoord.xy)-.5)/255.,1.); }`,F=`
uniform float uPxK; uniform float uBias;
in vec3 position, prev, next; in vec4 info;
float mppAt(vec3 p){ return max(dot(p-uCam,-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])),1.)*uPxK; }
void place(vec3 p,float halfPx,float mpp){
  vec3 T=next-prev, V=uCam-p; vec3 s=cross(T,V); float l=length(s); s=l>1e-4?s/l:vec3(1.,0.,0.);
  vec3 q=p+s*info.x*halfPx*mpp; gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);
  float d=length(V); vec4 b=projectionMatrix*viewMatrix*vec4(q+V/d*min(uBias+d*.0022,d*.5),1.); if(gl_Position.w>0.&&b.w>0.) gl_Position.z=b.z/b.w*gl_Position.w;
}`,I=`
${T}${F}
uniform highp sampler2D tState; uniform vec3 uWidth; /* min px, max px, dpr */ uniform float uThin, uCrowd, uFar, uShort; uniform vec3 uPal[6];
out float vS, vD, vHalf; flat out vec4 vSt; flat out vec3 vCol; out float vFlat, vMpp, vFog; flat out float vArea;
void main(){ vFog=mist(position.xy)*(1.-uLand);
  vec4 st=texelFetch(tState,ivec2(int(info.z+.5),0),0); int lv=int(st.r*255.+.5); vSt=vec4(st.g*255.,st.b,st.a*4.,float(lv/16%2)); vArea=float(lv/32%2); if(lv>=64&&vSt.w<.5) vSt.y*=uShort; vCol=uPal[lv%16];
  float mpp=mppAt(position); vMpp=mpp; float px=clamp(6./mpp/uWidth.z,uWidth.x,uWidth.y)*mix(vSt.z,1.,uThin); px=mix(px,2.,uThin);
  if(vSt.x>1.5&&uThin<.5) px=max(px,mix(mix(5.,3.4,uCrowd),3.,uFar)); if(vSt.w>.5&&uThin<.5) px=max(px,5.5);
  if(vArea>.5&&vSt.w<.5) px=1.4; vHalf=px*.5*uWidth.z; float pad=(1.5+(vSt.w>.5?4.5:0.)+.8)*uWidth.z, H=vHalf+pad; vS=info.x*H; vD=info.y; vFlat=info.w;
  place(position,st.b<.004?0.:H,mpp);
}`,L=`
${T} uniform float uFar, uCrowd, uFill, uCase, uReveal, uAlpha, uDim, uLines, uBoard, uArrow, uThin; uniform vec3 uWidth, uAlpen, uInk;
in float vS, vD, vHalf; flat in vec4 vSt; flat in vec3 vCol; in float vFlat, vMpp, vFog; flat in float vArea; out vec4 o;
float cov(float d,float e){ return 1.-smoothstep(e-.55,e+.55,d); }
void main(){
  if(vD>uReveal||vSt.y<.004) discard;
  float s=abs(vS),d=uWidth.z,h=vHalf,k=cov(s,h),mm=max(fwidth(vD),.001); vec3 white=vec3(1.),col=uLines>.5?uInk:vCol; vec3 c=white; float a=cov(s,h+uCase*d);
  if(vArea>.5&&vSt.w<.5){ c=col; a=k*.7; }
  else if(uLines>.5){ c=mix(white,col,cov(s,1.*d)); a=cov(s,2.3*d); }
  else if(vSt.x<.5) c=mix(white,col,k);
  else if(vSt.x<1.5&&uCrowd>.1&&vSt.w<.5){ /* on a crowded hill: a slim broken line, so closed never looks open */ float per=exp2(floor(log2(vMpp*13.*d)*2.+.5)*.5), q=abs(fract(vD/per)-.5)*per/mm, on=cov(s,1.*d)*cov(q,per/mm*.29); c=mix(white,col,on); a=max(on,cov(s,1.6*d)*.3); }
  else if(vSt.x<1.5){ float per=exp2(floor(log2(vMpp*12.*d)+.5)), q=abs(fract(vD/per)-.5)*per/mm, w=per/mm/6.; float on=k*cov(q,w); c=mix(white,col,on); a*=mix(.42,1.,on); }
  else { float e=1.5*d, in_=cov(s,h-e); c=mix(white,mix(col,white,max(in_*uFill,.11*uFar)),k); a*=1.-in_*.45; }
  if(uBoard>.5&&vFlat>.5){ float per=exp2(floor(log2(vMpp*16.*d)+.5)), q=abs(fract(vD/per)-.5)*per/mm; float r=length(vec2(q,s)); float R=max(h*.62,2.6*d); float b=cov(r,R); if(vFlat<1.5) b*=1.-cov(r,R-1.3*d); c=mix(c,white,cov(r,R+1.2*d)); c=mix(c,uInk,b); a=max(a,cov(r,R+1.2*d)); }
  if(uArrow>0.){ float q=(fract(vD/250.)-.5)*250./mm; float t=abs(q+s*.9), on=cov(t,1.1*d)*step(s,h+.5*d)*uArrow*step(20.,vD); vec3 ac=vSt.x<.5?white:col; c=mix(c,ac,on); a=max(a,on); }
  if(vSt.w>.5){ float l=h+1.5*d; float ring=cov(s,l+mix(4.,2.5,uThin)*d)*(1.-cov(s,l+1.*d)); c=mix(c,uAlpen,ring); a=max(a,ring); a=max(a,cov(s,l+1.*d)*step(l,s)); }
  a*=vSt.y*uAlpha*uDim*(1.-.92*vFog); if(a<.004) discard; o=vec4(toS(c),a);
}`,R=`
${T}${F} uniform vec4 uSize; /* min px, metres, max px, dpr */ out float vS, vHalf, vFog; flat out float vK; void main(){ vFog=mist(position.xy)*(1.-uLand); float mpp=mppAt(position); vHalf=clamp(uSize.y/mpp/uSize.w,uSize.x,uSize.z)*.5*uSize.w; vS=info.x*(vHalf+.8); vK=info.z>1.5?1.-smoothstep(1.,2.2,mpp*uSize.w):info.z; place(position,vHalf+.8,mpp); }`,z=`
${T} uniform vec3 uCol; uniform float uAlpha; in float vS, vHalf, vFog; flat in float vK; out vec4 o; void main(){ float a=(1.-smoothstep(vHalf-.5,vHalf+.6,abs(vS)))*uAlpha*vK*(1.-vFog); if(a<.01) discard; o=out3(uCol,a); }`,B=`
${T}${E} uniform float uTreeR, uGrow, uPxK, uPale, uFine, uClear, uTall;
in vec3 position, normal, tier; in vec4 inst, look; out float vT; out vec3 vP; out vec3 vL; out vec2 vS; out vec2 vQ; flat out float vI, vFog; flat out vec4 vK;
void main(){ vFog=veil(inst.xyz);
  vec2 uv=gridUv(inst.xy); vec4 sh=textureLod(tS,uv,0.), mk=textureLod(tM,uv,0.);
  float d=distance(inst.xyz,uCam), css=d*uPxK*uDpr, f=min(1.,pow(uTreeR/d,2.)), k=(f>=1.?1.:smoothstep(0.,.25*f,f-look.w))*uGrow, a=fract(look.x*7.3)*6.2832, s=sin(a), c=cos(a);
  /* in flight nothing stands between the eye and the run */
  vec2 ab=uFly.zw-uFly.xy, ap=inst.xy-uFly.xy; k*=smoothstep(uClear,uClear*1.4,length(ap-ab*sat(dot(ap,ab)/max(dot(ab,ab),1.))));
  /* far trees keep a readable size, and stay small beside a run so the cut is never covered */
  float outside=max(128.-mk.g*255.,0.), gap=clamp((css-1.2)*3.,0.,46.), big=max(0.,css*(5.2+3.2*look.x)-inst.w), far=smoothstep(.3,1.3,css);
  float h=(inst.w+min(big,max(0.,outside-gap)*.9))*k*mix(1.,step(gap,outside+.01),far)*(uPale>0.?mix(1.,.5,far):1.);
  vec3 p=position; float wd=mix(.34,.44,look.y)*(.85+.3*look.x)*mix(1.,1.15,far);
  if(uFine>.5){ float r=hash(vec2(tier.y,look.x*917.)); if(tier.x<.5&&tier.z<1.5){ p.xy*=.74+.5*r; p.z-=.035*r*step(.1,p.z); } p.xy+=(hash2(vec2(look.x*331.,7.))-.5)*.16*p.z*p.z; }
  p.xy=mat2(c,s,-s,c)*p.xy*h*wd; p.z*=h*uTall; vec3 n=normal; n.xy=mat2(c,s,-s,c)*n.xy;
  float top=(sh.b*2.-1.)*64., vis=mix(smoothstep(-3.,3.,p.z-top),sh.g,far), ao=smoothstep(.3,.98,mk.b)*.5+.5;
  vis*=mix(.62,1.,smoothstep(.0,.55,position.z)*.7+sh.r*.3); vec2 g=textureLod(tG,uv,1.).xy;
  /* from afar a tree takes the light of the slope it stands on, so ridges and gullies read through the forest */
  float own=lightT(normalize(n),vis,ao), land=lightT(normalize(vec3(-g*uEx*1.55,1.)),sh.g,ao);
  vT=mix(own*mix(.7,1.,smoothstep(0.,.45,position.z)),mix(own,land,.62),far); vS=vec2(vis,ao); vQ=vec2(tier.x,step(.5,tier.z)); vI=tier.y+look.x*57.; vL=vec3(position.xy*3.+look.x*40.,position.z); vK=vec4(look.xyz,far);
  vP=inst.xyz+p-vec3(0.,0.,.4); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);
}`,V=`
${T} in float vT; in vec3 vP; in vec3 vL; in vec2 vS; in vec2 vQ; flat in float vI, vFog; flat in vec4 vK; out vec4 o; uniform float uPale;
void main(){
  vec3 twig=mix(vec3(.085,.085,.092),vec3(.15,.145,.15),vK.x), sn=vec3(.791,.855,.905); vec3 c; vec3 fx=dFdx(vP), fy=dFdy(vP); float fq=fwidth(vQ.x);
  if(vK.y>.5) c=lightOn(mix(mix(twig,sn,mix(.14+.2*vL.z,.08,vK.w)),vec3(.62),uPale),vT);
  else {
    c=lightOn(mix(mix(mix(vec3(.017,.074,.043),vec3(.040,.130,.072),vK.x),sn,.07+.16*vK.z+.10*smoothstep(.5,1.,vL.z)),vec3(.62),uPale),vT);
    if(vK.w<1.){
      /* one flat tone per facet. Snow sits on the boughs with a hard edge; needles show at the tips, under each skirt and beneath */
      vec3 N=cross(fx,fy); N*=(dot(N,uCam-vP)<0.?-1.:1.)/max(length(N),1e-6); float r=fract(sin(floor(vI*13.)*12.9898)*43758.5), q=vQ.x, e=max(fq,.004), w=noise(vL.xy*3.4+vL.z*2.)-.5;
      float on=smoothstep(-e,e,q-(.13+.13*r+.26*w))*smoothstep(-e,e,.45+.16*(r-.5)+.45*w+.10*vK.z-q)*step(vQ.y,.5)*smoothstep(.08,.14,N.z);
      float t=lightT(N,vS.x,vS.y)*mix(1.,.55,smoothstep(.38,.8,q)*(1.-smoothstep(.86,1.,vL.z)))*mix(1.,.45,vQ.y);
      vec3 grn=mix(vec3(.020,.050,.031),vec3(.049,.102,.066),.7*r+.3*vK.x);
      vec3 near=mix(lightOn(mix(grn,vec3(.62),uPale),t*.75+.2),lightOn(sn,min(1.,t*.9+.12)),on);
      c=mix(near,c,vK.w);
    }
  }
  o=out3(through(c,vP,vFog),1.); }`,H=`
${T}${E} in vec3 position, normal; in vec4 inst, dims; out vec3 vN, vP, vW; flat out vec2 vK; flat out float vFog; out float vVis;
void main(){ vFog=veil(inst.xyz); float s=sin(inst.w), c=cos(inst.w); vec3 p=position; float gable=dims.w<.5&&min(dims.x,dims.y)<26.?1.:0.; if(p.z>1.01) p.z=mix(1.03,1.+.55*min(1.,min(dims.x,dims.y)/dims.z*.7),gable); vec3 n=normal; if(gable<.5&&abs(n.y)>.1&&n.z>.1) n=vec3(0.,0.,1.);
  vK=vec2(dims.w,step(.1,n.z)); p*=dims.xyz; vP=p; p.xy=mat2(c,s,-s,c)*p.xy; n.xy=mat2(c,s,-s,c)*n.xy; vN=n; vec4 sh=textureLod(tS,gridUv(inst.xy),0.); vVis=smoothstep(-3.,3.,p.z-(sh.b*2.-1.)*64.);
  vW=inst.xyz+p; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,U=`
${T} uniform vec3 uWallC, uSteel; in vec3 vN, vP, vW; flat in vec2 vK; flat in float vFog; in float vVis; out vec4 o;
void main(){ vec3 N=normalize(vN); float t=lightT(N,vVis,.92); vec3 c; if(vK.x<.5) c=vK.y>.5?ramp(t):lightOn(uWallC,t); else c=vK.x<1.5&&vK.y>.5&&N.z>.8?ramp(t):lightOn(uSteel,t);
  if(uNight>.3&&vK.x<.5&&vK.y<.5){ vec2 q=vec2(vP.x+vP.y,vP.z)/vec2(3.4,3.2); vec2 f=abs(fract(q)-.5); float w=step(f.x,.26)*step(f.y,.24)*step(.55,hash(floor(q)+floor(vP.xy*.01))); c+=vec3(1.,.72,.42)*(.06+w*.5)*uNight; }
  o=out3(through(c,vW,vFog),1.); }`,W=`
${T}${E} in vec3 position, normal; in vec2 part; in vec4 inst, more; out vec3 vN, vW; flat out float vFog, vSeed, vPart; out float vVis;
void main(){ vFog=veil(inst.xyz); vPart=part.x; vSeed=more.y; vec3 p=position, n=normal; p.z+=part.y*more.x; float q=more.z, s=sin(q), c=cos(q); mat2 r=mat2(c,s,-s,c); p.xy=r*p.xy; n.xy=r*n.xy; p*=more.w; s=sin(inst.w); c=cos(inst.w); r=mat2(c,s,-s,c); p.xy=r*p.xy; n.xy=r*n.xy;
  vN=n; vW=inst.xyz+p; vec4 sh=textureLod(tS,gridUv(vW.xy),0.); vVis=smoothstep(-3.,3.,position.z*0.+more.x+4.-(sh.b*2.-1.)*64.); gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,G=`
${T} uniform vec3 uPaint; in vec3 vN, vW; flat in float vFog, vSeed, vPart; in float vVis; out vec4 o;
vec3 coat(float r){ r=fract(r)*6.; return r<1.?vec3(.62,.085,.06):r<2.?vec3(.03,.16,.42):r<3.?vec3(.72,.36,.03):r<4.?vec3(.02,.27,.25):r<5.?vec3(.30,.05,.19):vec3(.50,.52,.56); }
void main(){ vec3 N=normalize(vN), V=normalize(uCam-vW); float t=lightT(N,vVis,.95); vec3 c; int k=int(vPart+.5);
  if(k==7) c=ramp(t); else if(k==2){ vec3 R=reflect(-V,N); c=mix(lightOn(vec3(.05,.075,.10),t),skyTo(R),.35+.4*pow(1.-sat(dot(N,V)),3.)); c+=vec3(1.,.74,.42)*uNight*.55; }
  else { vec3 a=k==0?vec3(.115,.135,.155):k==1?uPaint:k==3?coat(vSeed*7.7):k==4?mix(vec3(.022,.028,.045),vec3(.09,.075,.06),step(.6,fract(vSeed*3.1))):k==5?mix(vec3(.62),vec3(.03),step(.5,fract(vSeed*5.3))):k==6?coat(vSeed*3.3):vec3(.27,.31,.34); c=lightOn(a,t); vec3 Hh=normalize(uL+V); c+=uLit*(k==0||k==8?.10:.05)*pow(sat(dot(N,Hh)),24.)*vVis; }
  o=out3(through(c,vW,vFog),1.); }`,K=`
${T}${E} in vec4 shape, from, to, upw, tint; uniform float uFlat; uniform vec3 uFoot, uUpN; out vec3 vN, vW; flat out vec4 vTint; flat out float vVis;
void main(){ vec3 d=to.xyz-from.xyz; float l=max(length(d),1e-4); d/=l; vec3 y=normalize(upw.xyz-d*dot(upw.xyz,d)+vec3(0.,0.,1e-5)), x=cross(y,d); float r=mix(1.,upw.w,shape.z), cap=min(from.w,to.w)*.9;
  vec3 p=from.xyz+d*(shape.z*l+shape.w*cap)+(x*shape.x*from.w+y*shape.y*to.w)*r; vN=normalize(x*shape.x/from.w+y*shape.y/to.w+d*shape.w/cap*1.2); vTint=tint; vec4 sh=textureLod(tS,gridUv(uFoot.xy),0.); vVis=sh.r;
  if(uFlat>.5){ float h=dot(p-uFoot,uUpN), k=max(dot(uL,uUpN),.16); p-=uL*(h/k); p+=uUpN*.03; }
  vW=p; vec4 c=projectionMatrix*viewMatrix*vec4(p,1.); if(uFlat>.5){ vec4 b=projectionMatrix*viewMatrix*vec4(p+normalize(uCam-p)*.6,1.); c.z=b.z/b.w*c.w; } gl_Position=c; }`,q=`
${T} uniform float uFlat; in vec3 vN, vW; flat in vec4 vTint; flat in float vVis; out vec4 o;
void main(){ if(uFlat>.5){ o=out3(mix(vec3(1.),mix(uDeep,uShade,.35),max(vVis,uNight*.6)),1.); return; }
  vec3 N=normalize(vN), V=normalize(uCam-vW); float t=lightT(N,max(vVis,.35),.98); vec3 c=lightOn(vTint.rgb,mix(t,1.,.12)); c+=mix(uShade,uLit,.5)*.10*pow(1.-sat(dot(N,V)),3.); c+=uLit*vTint.a*.35*pow(sat(dot(N,normalize(uL+V))),30.)*max(vVis,.3); o=out3(c,1.); }`,J=`
${T} uniform float uPxK; in vec4 position; out float vA; void main(){ vA=position.w; float d=distance(position.xyz,uCam); gl_Position=projectionMatrix*viewMatrix*vec4(position.xyz,1.); gl_PointSize=position.w<=0.?0.:clamp((.045+.30*(1.-position.w))/(d*uPxK),1.,60.); if(position.w<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,Y=`
${T} in float vA; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=(1.-smoothstep(.25,1.,r))*smoothstep(0.,.45,vA)*.42; if(a<.01) discard; o=out3(mix(uTurn,uLit,.5),a); }`,X=`
${T} in vec4 position; out float vE, vF; out vec3 vW; void main(){ vF=abs(position.w); vE=sign(position.w); vW=position.xyz; vec4 c=projectionMatrix*viewMatrix*vec4(position.xyz,1.), b=projectionMatrix*viewMatrix*vec4(position.xyz+normalize(uCam-position.xyz)*min(.8,distance(uCam,position.xyz)*.06),1.); c.z=b.z/b.w*c.w; gl_Position=c; }`,Z=`
${T} in float vE, vF; in vec3 vW; out vec4 o; void main(){ float a=(1.-smoothstep(.45,1.,abs(vE)))*vF*.62; if(a<.01) discard; o=out3(mix(uShade,uTurn,.25),a); }`,Q=[`easy`,`intermediate`,`advanced`,`expert`,`park`,`unrated`],$={easy:`#0A7F45`,intermediate:`#1A5BC9`,advanced:`#10151F`,expert:`#10151F`,park:`#C2500A`,unrated:`#5C667A`};function ee(e,t,n){let r=e.runs.length,g=new Uint8Array(r*4),h=new o(g,r,1,C,k);h.magFilter=h.minFilter=b,h.needsUpdate=!0;let j=t.ribbons,m=x({position:[j.pos,3],prev:[j.prev,3],next:[j.next,3],info:[j.info,4]},j.index),p=new i;for(let e in m.attributes)p.setAttribute(e,m.attributes[e]);p.setIndex(m.index),p.setDrawRange(0,0);let w={tState:{value:h},uWidth:{value:[4,9,1]},uThin:{value:0},uCase:{value:1.5},uFill:{value:.9},uCrowd:{value:0},uShort:{value:1},uPal:{value:Q.map(e=>new a($[e]))},uReveal:{value:0},uLines:{value:0},uBoard:{value:0},uArrow:{value:0},uDim:{value:1},uAlpen:{value:new a(`#B52A59`)},uInk:{value:new a(`#17213A`)}},u=(e,t,r,b)=>v(b,c(I,L,{...n,...w,uAlpha:{value:e},uBias:{value:t}},{transparent:!0,depthWrite:!1,side:2}),r),y=[u(.25,42,3,m),u(1,4,5,m),u(1,14,6,p)],M=new d;M.add(...y);let S=e.runs.map(_),T=new Float32Array(r).fill(1),E=new Float32Array(r).fill(1),D=new Float32Array(r).fill(1),O=new Float32Array(r).fill(1),s=e.runs.map(()=>`unknown`),A=-1,l=()=>{for(let t=0;t<r;t++)g[t*4]=Q.indexOf(S[t])+(t===A?16:0)+(e.runs[t].area?32:0)+(e.runs[t].len<300&&E[t]<1.2?64:0),g[t*4+1]=s[t]===`open`?0:s[t]===`closed`?1:2,g[t*4+2]=Math.round(T[t]*255),g[t*4+3]=Math.round(E[t]*63.75);h.needsUpdate=!0};return{group:M,own:w,levels:S,alpha:D,maxDist:Math.max(1,...e.runs.map(e=>e.len)),set(t,n,b,d,g){s=t,A=b??-1;let h=n&&new Set(n);for(let t=0;t<r;t++){let n=e.runs[t],r=h&&!h.has(S[t])||n.use.some(e=>e===`hike`||e===`skitour`);D[t]=t===b?1:r?0:(b===null?1:.35)*(S[t]===`unrated`&&!n.n?.6:1),O[t]=t===b?2:t===d?1.5:1,g&&(T[t]=D[t],E[t]=O[t])}p.setDrawRange(b===null?0:j.ranges[b*2],b===null?0:j.ranges[b*2+1]),y[2].visible=b!==null,l()},step(e){let t=!1,n=1-Math.exp(-e*24);for(let e=0;e<r;e++){let r=D[e]-T[e],b=O[e]-E[e];Math.abs(r)>.01||Math.abs(b)>.01?(T[e]+=r*n,E[e]+=b*n,t=!0):(T[e]=D[e],E[e]=O[e])}return t&&l(),t},flats(t){let n=j.info;for(let e=3;e<n.length;e+=4)n[e]=0;w.uBoard.value=+!!t?.length;for(let r of t??[]){let t=j.ranges[r.run*2],b=j.ranges[r.run*2+1];if(!b)continue;let d=j.index[t],g=j.index[t+b-1],h=e.runs[r.run].len/(n[g*4+1]||1);for(let e=d;e<=g;e++){let t=n[e*4+1]*h;t>=r.from-8&&t<=r.to+8&&(n[e*4+3]=r.level===`likely`?2:1)}}m.getAttribute(`info`).needsUpdate=!0},dispose(){m.dispose(),p.dispose(),h.dispose(),y.forEach(e=>e.material.dispose())}}}export{r as A,B as C,v as D,n as E,c as O,V as S,x as T,P as _,l as a,Z as b,K as c,G as d,W as f,f as g,N as h,H as i,e as k,z as l,J as m,ee as n,A as o,Y as p,U as r,q as s,$ as t,R as u,s as v,t as w,X as x,O as y};