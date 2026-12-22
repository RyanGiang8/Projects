/* The flying koi: a rounded, painted body with long veil fins, bent along a spine of points given in screen pixels.
   It is drawn like the clouds (no depth), so it passes in front of the land, behind any cloud that is nearer, and out again. */
import { THREE, U, clamp, lerp, smooth } from '../kit.js';
import { uni, TOON, C, V, sm, OUTFRAG } from './koi-paint.js';
const NS=64, F=v=>v.toFixed(3);
/* s runs 0 nose .. 1 fin tip; the body itself ends near .74 */
const BODY=`float hgt(float s){float u=clamp(s/.75,0.,1.);return sqrt(clamp(s/.022,0.,1.))*.108*pow(sin(3.1416*pow(clamp(u*.965+.018,0.,1.),.70)),.80)*mix(1.,.80,smoothstep(.55,1.,u))+.020*smoothstep(.55,.95,u);}`;
const SP=`uniform sampler2D tS;uniform float uL;
vec3 tx(float s,int row){float f=clamp(s,0.,1.)*${F(NS-1)};int i=int(floor(f)),j=min(i+1,${NS-1});return mix(texelFetch(tS,ivec2(i,row),0).xyz,texelFetch(tS,ivec2(j,row),0).xyz,f-float(i));}
void frame(float s,out vec3 P,out vec3 T,out vec3 N,out vec3 B){P=tx(s,0);T=normalize(tx(s,2));N=normalize(tx(s,1));B=normalize(cross(N,T));N=cross(T,B);if(s>1.)P+=T*(s-1.)*uL;}`;
const END=`uniform float uA,uGlow,uSide;uniform vec2 wl;uniform vec3 uHz;uniform float uHa;
  vec4 done(vec3 c,float a,vec3 night){c=mix(c,uHz,uHa*(1.-uNight));vec3 dk=c*mix(uTMid,uTHi,.75);c=mix(mix(c,dk,smoothstep(0.,.2,uNight)),night,smoothstep(.5,.95,uNight));c=mix(c,vec3(1.,.97,.86),uGlow);return vec4(c,a*uA*uSide*mix(wl.y,1.,smoothstep(wl.x-6.,wl.x+10.,gl_FragCoord.y)));}`;
export function createKoi(q){
  const data=new Float32Array(NS*3*4), tS=new THREE.DataTexture(data,NS,3,THREE.RGBAFormat,THREE.FloatType); tS.minFilter=tS.magFilter=THREE.NearestFilter;
  const u={...uni,uSide:{value:1},uTime:{value:0},tS:{value:tS},uL:{value:100},uA:{value:1},uGlow:{value:0},wl:{value:new THREE.Vector2(-1e5,1)},uHz:{value:C('#d6ecf6')},uHa:{value:0},uBeat:{value:0},uDrag:{value:V()}};
  const group=new THREE.Group(), opt={transparent:true,depthTest:false,depthWrite:false};
  /* body */
  const seg=56,ring=20,P=[],I=[]; for(let i=0;i<=seg;i++)for(let j=0;j<=ring;j++)P.push(Math.pow(i/seg,1.5)*.76,j/ring*Math.PI*2,0); for(let i=0;i<seg;i++)for(let j=0;j<ring;j++){const a=i*(ring+1)+j,b=a+ring+1;I.push(a,b,a+1,a+1,b,b+1)}
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setIndex(I);
  const body=new THREE.Mesh(g,sm({...opt,uniforms:u,vertexShader:SP+BODY+`varying vec3 vN,vP;varying vec2 vS;void main(){float s=position.x,a=position.y;vec3 P,T,N,B;frame(s,P,T,N,B);float h=hgt(s)*uL;vec3 n=N*cos(a)+B*sin(a)*1.25,p=P+N*cos(a)*h+B*sin(a)*h*.80;vS=vec2(s,a);vN=normalMatrix*(n-T*.35*smoothstep(.2,.0,s));vec4 v=modelViewMatrix*vec4(p,1.);vP=v.xyz;gl_Position=projectionMatrix*v;}`,
    fragmentShader:TOON+END+`varying vec3 vN,vP;varying vec2 vS;
    float spot(vec2 p,float s,float a,float w,float h){vec2 d=(p-vec2(s,a))/vec2(w,h);return exp(-dot(d,d));}
    void main(){float s=vS.x,a=atan(sin(vS.y),cos(vS.y)),A=abs(a);vec3 N=normalize(vN),Vv=normalize(-vP);vec2 p=vec2(s,a);
      vec3 b=mix(vec3(1.,.955,.86),vec3(.99,.93,.84),smoothstep(1.2,2.4,A));
      float n=(vn(vec2(s*26.,a*3.))-.5)*.34, m=spot(p,.085,.1,.055,.85)+spot(p,.285,.55,.085,1.0)+spot(p,.33,-.75,.05,.7)+spot(p,.475,-.45,.075,1.05)+spot(p,.635,.4,.055,1.1), k=smoothstep(.46,.52,m+n);
      vec3 r=mix(vec3(.84,.085,.022),vec3(.95,.20,.045),smoothstep(.52,.95,m+n)); b=mix(b,r,k);
      float u=s*46.,v=a*4.2,row=floor(u);v+=.5*mod(row,2.);vec2 f=fract(vec2(u,v))-vec2(0.,.5);float d=length(vec2(f.x*.95,f.y*1.1)),fw=fwidth(u),e=smoothstep(.55-fw,.56,d)*(1.-smoothstep(.66,.67+fw,d))*(1.-smoothstep(.35,.8,fw))*smoothstep(.17,.24,s)*smoothstep(2.3,1.6,A);b*=1.-e*mix(.16,.26,k);
      float gill=exp(-pow((s-.158-.018*cos(a*1.3))/.0055,2.))*smoothstep(.25,.7,A)*smoothstep(2.5,1.9,A);
      float l=dot(N,uSun)*.5+.5+(vn(p*vec2(30.,3.))-.5)*.05;vec3 c=mix(tones(b,l),b*mix(vec3(.62,.34,.44),vec3(1.05),smoothstep(.36,.42,l)),k);
      c=mix(c,b*vec3(.55,.62,.78),gill*.75);
      vec2 ey=vec2(s-.066,(A-1.18)*.052)*70.;float er=length(ey);c=mix(c,vec3(.95,.80,.42),smoothstep(1.15,.95,er));c=mix(c,vec3(.012,.03,.07),smoothstep(.86,.70,er));c=mix(c,vec3(1.),smoothstep(.30,.18,length(ey-vec2(-.22,-.28))));
      float fr=1.-clamp(dot(N,Vv),0.,1.);c=mix(c,vec3(.10,.22,.38),smoothstep(.72,.95,fr)*.62*smoothstep(.95,.35,l));c=mix(c,vec3(1.,.98,.88),smoothstep(.6,.85,fr)*smoothstep(.6,.85,l)*.5);
      vec3 nt=c*mix(vec3(.10,.19,.40),vec3(.30,.44,.66),smoothstep(.45,.75,l))+vec3(.40,.70,1.)*smoothstep(.55,.95,fr)*.42*smoothstep(.3,.75,l)+vec3(1.,.22,.03)*k*(.10+.30*smoothstep(.35,.8,l))*(1.-smoothstep(1.2,.9,er));
      gl_FragColor=done(c,1.,nt);${OUTFRAG}}`}));
  /* a veil: grid across(0..1) x out(0..1); roots on the body between s0 and s1 at angle a0, flows back and out */
  const veil=(list,nx,ny)=>{ const P=[],A=[],B=[],I=[]; for(const o of list){ const b=P.length/3; for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){P.push(i/nx,j/ny,o.id);A.push(o.s0,o.s1,o.ang,o.root);B.push(o.len,o.out,o.fan,o.ph)} for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=b+j*(nx+1)+i;I.push(a,a+1,a+nx+1,a+1,a+nx+2,a+nx+1)} }
    const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('aA',new THREE.Float32BufferAttribute(A,4)); g.setAttribute('aB',new THREE.Float32BufferAttribute(B,4)); g.setIndex(I);
    return new THREE.Mesh(g,sm({...opt,side:THREE.DoubleSide,uniforms:{...u},vertexShader:SP+BODY+`attribute vec4 aA,aB;uniform float uBeat,uTime;varying vec3 vP;varying vec3 vF;varying float vK;
      void main(){float i=position.x,j=position.y,s=mix(aA.x,aA.y,i),a=aA.z;vec3 P,T,N,B;float back=aB.x*j*(.62+.38*i);
        frame(s+back*.9,P,T,N,B);vec3 P0,T0,N0,B0;frame(s,P0,T0,N0,B0);float h=hgt(s)*aA.w;
        float sw=sin(uBeat-j*2.6-i*1.2+aB.w)*j*j, sw2=sin(uTime*1.7-j*3.4+i*2.6+aB.w*1.7)*j*j;
        if(position.z>6.5){float sg=position.z<7.5?1.:-1.;N=normalize(vec3(-T.y,T.x,.12*sg)+T*.0001)*sg;N0=normalize(vec3(-T0.y,T0.x,.12*sg)+T0*.0001)*sg;a=0.;}   // the tail always opens toward you, however the fish is turned
        float fl=min(1.,aB.x/.27);sw*=fl;sw2*=fl; vec3 o0=N0*cos(a)+B0*sin(a),o=N*cos(a)+B*sin(a),c=cross(T,o);float ot=aB.y*(j*(1.-.35*j)),fan=aB.z*(i-.5)*j;
        vec3 p=mix(P0,P,smoothstep(0.,.25,j))+(o0*h*(1.-j)+o*(h*j+ot))*uL+o*fan*uL+c*(sw*.050+sw2*.030)*uL+o*(sw2*.022)*uL;
        vF=vec3(i,j,position.z);vK=sw2;vec4 v=modelViewMatrix*vec4(p,1.);vP=v.xyz;gl_Position=projectionMatrix*v;}`,
      fragmentShader:TOON+END+`varying vec3 vP;varying vec3 vF;varying float vK;
      void main(){float i=vF.x,j=vF.y,id=vF.z;float ed=1.-.09*vn(vec2(i*2.6+id*7.,id))-(id>6.5?.20*pow(abs(id<7.5?1.-i:i),2.):0.),t=j/ed,ea=fwidth(t);if(t>1.+ea)discard;
        float fw=fwidth(i*13.),ray=abs(fract(i*13.+sin(j*3.+id)*.35)-.5)*2.;float line=smoothstep(.70,.95,ray)*(1.-smoothstep(.6,1.4,fw));
        vec3 c=mix(vec3(.88,.13,.035),vec3(1.,.46,.20),smoothstep(.0,.42,t));c=mix(c,vec3(1.,.93,.85),smoothstep(.32,.74,t));c=mix(c,vec3(.62,.80,.97),smoothstep(-.1,.6,vK+vn(vec2(i*4.,j*2.))-.5)*.45*smoothstep(.2,.6,t));
        c=mix(c,vec3(.93,.38,.18),line*.55*(1.-smoothstep(.5,1.,t)));c=mix(c,vec3(1.,.99,.95),smoothstep(.90,.985,t)*.8);
        float al=mix(.98,.66,smoothstep(.05,.75,t));al+=line*.20+smoothstep(.90,.985,t)*.30;al*=smoothstep(.0,.03,i)*smoothstep(1.,.97,i);
        vec3 nt=c*vec3(.26,.42,.74)+vec3(1.,.50,.20)*(smoothstep(.72,1.,t)*.42+line*.14);
        gl_FragColor=done(c,min(al,1.)*(1.-smoothstep(1.-ea,1.+ea,t)),nt);${OUTFRAG}}`})) };
  const pec=s=>({s0:.200,s1:.262,ang:s*1.95,root:.92,len:.27,out:.215,fan:.17,ph:s,id:s>0?1:2});
  /* side fins are painted twice, behind the body and before it, and cross-fade as it rolls: nothing ever swaps places */
  const sides=[1,-1].flatMap(s=>[0,1].map(front=>{ const m=veil([pec(s)],10,12); m.material.uniforms.uSide={value:1}; m.renderOrder=0; m.userData={s,front}; return m }));
  const back=veil([{s0:.27,s1:.52,ang:0,root:.94,len:.11,out:.075,fan:.02,ph:.5,id:5}],16,9);
  const tail=veil([{s0:.690,s1:.752,ang:0,root:.80,len:.42,out:.135,fan:.27,ph:.3,id:7},{s0:.690,s1:.752,ang:0,root:.80,len:.42,out:.135,fan:.27,ph:.6,id:8}],14,20);
  group.add(...sides,tail,body,back); group.traverse(o=>{o.frustumCulled=false});
  /* pts: function(i,out) giving spine point i of NS in pixels (x right, y up, z toward us) */
  const T=V(),N=V();
  function pose(sp,L,beat,t,roll){ u.uL.value=L; u.uBeat.value=beat; u.uTime.value=t; let bz=0;
    for(let i=0;i<NS;i++){ const a=Math.max(0,i-1)*3,b=Math.min(NS-1,i+1)*3,r=i*4; T.set(sp[b]-sp[a],sp[b+1]-sp[a+1],sp[b+2]-sp[a+2]).normalize();
      /* its back stays up and a little toward us; swimming straight up or down shows the back, so it never snaps over */
      N.set(roll*T.y,1-roll*T.x,.62).addScaledVector(T,-N.dot(T)).normalize(); data[r]=sp[i*3];data[r+1]=sp[i*3+1];data[r+2]=sp[i*3+2]; data[NS*4+r]=N.x;data[NS*4+r+1]=N.y;data[NS*4+r+2]=N.z; data[NS*8+r]=T.x;data[NS*8+r+1]=T.y;data[NS*8+r+2]=T.z; if(i===14)bz=N.x*T.y-N.y*T.x }
    tS.needsUpdate=true; const e=.02; tail.position.z=-e;body.position.z=0;back.position.z=e; for(const m of sides){ const f=smooth(.06,.42,m.userData.s*bz); m.material.uniforms.uSide.value=m.userData.front?f:1-f; m.position.z=(m.userData.front?2:-2)*e; m.visible=m.material.uniforms.uSide.value>.01 } }
  return {group,u,pose,NS,body} }
