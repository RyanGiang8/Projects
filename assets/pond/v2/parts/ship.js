/* The wandering house that carries the name. At home it hangs over the bridge with the sign below it. Scroll, and it winds the sign up
   into its hold, turns round and sails off; scroll back, and it turns to face you, flies home and lets the sign down again. */
import { THREE, U, GLSL, uniforms, rng, lerp, smooth, clamp, painted, canvasTex } from '../kit.js';
import { Geo, mat4, round, rect, tiles, shoji, boards, plaster, lantern, face } from './village.js';
const TAU=Math.PI*2, SERIF="'Shippori Mincho',serif", SANS="'Hanken Grotesk',sans-serif";
const v=(x,y,z)=>new THREE.Vector3(x,y,z);
/* keep the baked sun shadow from being redone every time the machine sways */
const settle=o=>{ o.traverse(m=>{ if(m.isMesh){ const f=m.onBeforeRender; let n=0; if(f)m.onBeforeRender=function(...a){ if(n++<1)f.apply(this,a) } } }); return o };
const done=(g,name,o={})=>settle(g.finish({name,ground:-99,ao:/fin/.test(name)?.12:1,map:1024,...o}));

/* painted cloth or board: shaded in two tones, moves in the wind, and can glow from within at night */
function cloth(map,o={}){ return new THREE.ShaderMaterial({ side:THREE.DoubleSide, uniforms:uniforms({map:{value:map},uRip:{value:o.ripple||0},uGl:{value:o.glow||0},uFlat:{value:o.flat?1:0}}),
  vertexShader:`uniform float uTime,uRip; varying vec2 vU; varying vec3 vN,vW; void main(){ vU=uv; vec3 p=position,n=normal; if(uRip>0.){ float k=(1.-uv.x), a=uRip*smoothstep(0.,.35,k)*(.55+.45*k), f=k*8.5-uTime*2.6, h=k*4.1-uTime*1.7+uv.y*.8; p.z+=a*(sin(f)*.22+sin(h)*.16); p.y+=a*sin(k*3.6-uTime*1.5)*.16; n=normalize(vec3(a*(cos(f)*.26+cos(h)*.09),0.,1.)); }
    vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:GLSL+`uniform sampler2D map; uniform float uGl,uFlat; varying vec2 vU; varying vec3 vN,vW; void main(){ vec4 t=texture2D(map,vU); if(t.a<.5)discard; vec3 n=normalize(vN); if(dot(n,cameraPosition-vW)<0.)n=-n; float b=fbm2(vU*vec2(26.,9.))-.5, l=dot(n,uSun)*.5+.5+b*.10;
    vec3 c=t.rgb; if(uFlat<.5){ c*=mix(vec3(.62,.70,.90),vec3(1.),smoothstep(.40,.47,l)); c=mix(c,c*1.04+vec3(.03,.025,.01),smoothstep(.76,.82,l)); } c*=1.+b*.07;
    vec3 o=relight(c,vW,n); float on=smoothstep(.36,.56,uNight)*uGl; o=mix(o,t.rgb*mix(vec3(1.02,.56,.24),vec3(1.22,.92,.56),smoothstep(-.6,.5,-n.y))*(1.+.03*sin(uTime*2.7)*sin(uTime*4.1)),on);
    gl_FragColor=vec4(aerial(o,distance(vW,cameraPosition)*.6),1.);
    #include <colorspace_fragment>
  }` }) }
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')]};
const grain=(g,w,h,n,c,r)=>{ for(let i=0;i<n;i++){ g.strokeStyle=c; g.globalAlpha=r.range(.05,.2); g.lineWidth=r.range(1,3); const y=r()*h,x=r()*w,l=r.range(80,420); g.beginPath(); g.moveTo(x,y); g.bezierCurveTo(x+l*.3,y+r.range(-4,4),x+l*.6,y+r.range(-4,4),x+l,y+r.range(-3,3)); g.stroke() } g.globalAlpha=1 };

/* ---------- the name board: pale painted wood in five leaves that fold away like a screen ----------
   Under the name it says three things in turn: a short welcome, who he is, and then the way onward. */
// the words come from the page itself (#nameCloud and the link), so there is one place to change them
const words=(q,d)=>document.querySelector(q)?.textContent.replace(/\s+/g,' ').trim()||d;
const NAME=words('#nameCloud h1','Ryan Giang'), SAY=[words('#nameCloud .hello','Welcome to my portfolio!'),words('#nameCloud .sub',''),words('.more','Scroll to learn more')], WHEN=[.1,2.3,4.8];   // seconds after it opens that each one is brushed on
const BD={folds:[-5.36,-3.06,-1.02,1.02,3.06,5.36],W:10.72,H:3.72};
const RIM=-1.66;   // the lip of the hold, in the ship's own height: nothing of the board is drawn above it
const uTop={value:0}, calmly=matchMedia('(prefers-reduced-motion: reduce)');
function nameBoard(){ const {folds,H,W}=BD, r=rng(21), S=new THREE.Group(), K=170,[bc,b]=canvas(Math.round(W*K),Math.round(H*K)),w=bc.width,h=bc.height;
  const streak=(x,y,l,t,col,al)=>{ b.fillStyle=col; b.globalAlpha=al; b.beginPath(); b.moveTo(x,y); b.quadraticCurveTo(x+l*.35,y-t,x+l,y+t*.2); b.quadraticCurveTo(x+l*.45,y+t,x,y); b.fill(); b.globalAlpha=1 };
  for(let i=0;i<3;i++){ b.fillStyle=['#f8e3b9','#f4dba9','#f7e0b3'][i]; b.fillRect(0,i*h/3,w,h/3+1); if(i){b.fillStyle='rgba(150,96,58,.38)';b.fillRect(0,i*h/3-1.5,w,3);b.fillStyle='rgba(255,246,220,.8)';b.fillRect(0,i*h/3+1.5,w,4)} }
  for(let j=0;j<40;j++)streak(r()*w,r()*h,r.range(120,420),r.range(1.5,3.5),'#dcae74',.34); b.strokeStyle='#8a5536'; b.lineWidth=.20*K; b.strokeRect(0,0,w,h); b.strokeStyle='#5a3226'; b.lineWidth=5; b.strokeRect(.10*K,.10*K,w-.20*K,h-.20*K);
  /* the words, laid out in the board's own units. ink(i,wiped area) gives the colour of: 0 name, 1 welcome, 2 who he is, 3 the way onward, 4 its arrow */
  const Y0=1.98, X=W/2; let two=null;
  const say=(g,t,y,z,f,max)=>{ const F=n=>g.font=`600 ${n*100}px ${f}`; F(z); F(z*Math.min(1,max*100/g.measureText(t).width)); g.fillText(t,X*100,y*100) };
  const split=g=>{ if(two)return two; const m=t=>{g.save();g.font=`600 60px ${SANS}`;const n=g.measureText(t).width/100;g.restore();return n}, a=SAY[1].split(' '); two=[SAY[1]]; if(m(SAY[1])>W-1.6){let best=1e9;for(let i=1;i<a.length;i++){const l=[a.slice(0,i).join(' '),a.slice(i).join(' ')],n=Math.max(m(l[0]),m(l[1]));if(n<best){best=n;two=l}}} return two };
  const letter=(g,ink,bob=0)=>{ g.save(); g.scale(.01,.01); /* drawn in hundredths, so type sizes stay ordinary numbers */ g.textAlign='center'; g.textBaseline='alphabetic'; const on=i=>{const c=ink(i);if(c)g.fillStyle=g.strokeStyle=c;return c};
    if(on(0))say(g,NAME,1.60,1.58,SERIF,W-1.6); if(on(1))say(g,SAY[0],2.94,.70,SANS,W-1); if(on(2)){const l=split(g);if(l.length<2)say(g,l[0],2.94,.70,SANS,W-1);else l.forEach((t,i)=>say(g,t,2.60+i*.66,.60,SANS,W-1))} if(on(3))say(g,SAY[2],2.72,.70,SANS,W-1);
    if(on(4)){g.lineWidth=10.5;g.lineCap=g.lineJoin='round';g.beginPath();g.moveTo(X*100-27,305+bob*100);g.lineTo(X*100,331+bob*100);g.lineTo(X*100+27,305+bob*100);g.stroke()} g.restore() };
  // painted into the scene, one to a colour channel, with a second sheet for the lower half: used while the board folds and in the pond's reflection
  const sheet=(hh,up,cols)=>{ const [c,g]=canvas(w,hh); g.fillStyle='#000'; g.fillRect(0,0,w,hh); g.globalCompositeOperation='lighter'; g.scale(K,K); g.translate(0,-up); letter(g,i=>cols[i]); return c };
  const m1=sheet(h,0,['#f00','#0f0','#00f']), m2=sheet(Math.round((H-Y0)*K),Y0,[,,,'#f00','#0f0']);
  const tex=c=>({value:canvasTex(c,{colorSpace:THREE.NoColorSpace,anisotropy:8})}), uni={map:{value:canvasTex(bc,{anisotropy:8})},k1:tex(m1),k2:tex(m2),uSay:{value:new THREE.Vector3()},uHot:{value:0},uInk:{value:1}}, leaves=[];
  for(let L=0;L<5;L++){ const x0=folds[L], x1=folds[L+1], mid=(x0+x1)/2, G=new THREE.Group(), uTurn={value:0};
    const box=new THREE.BoxGeometry(x1-x0+.004,H,.09); box.translate(0,-H/2,0); const uv=box.attributes.uv,ps=box.attributes.position,nm=box.attributes.normal; for(let i=0;i<uv.count;i++)uv.setXY(i,Math.abs(nm.getX(i))>.5?.004:(ps.getX(i)+mid+W/2)/W,Math.abs(nm.getY(i))>.5?.995:1+ps.getY(i)/H);
    G.add(new THREE.Mesh(box,new THREE.ShaderMaterial({ uniforms:uniforms({uTop,uTurn,...uni}),
      vertexShader:'uniform float uTop; varying vec2 vU; varying vec3 vN,vW; varying float vY,vF; void main(){ vU=uv; vF=step(.5,normal.z); vY=position.y+uTop; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*vec3(0.,0.,1.)); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader:GLSL+`uniform sampler2D map,k1,k2; uniform vec3 uSay; uniform float uTurn,uHot,uInk; varying vec2 vU; varying vec3 vN,vW; varying float vY,vF; float wipe(float t){ float x=vU.x+(vnoise(vU*vec2(34.,15.))-.5)*.07; return smoothstep(x-.05,x+.05,t*1.2-.1); }
      void main(){ if(vY>${RIM.toFixed(2)})discard; vec3 c=texture2D(map,vU).rgb,k=texture2D(k1,vU).rgb; float a=wipe(uSay.x),b=wipe(uSay.y),d=wipe(uSay.z), y=(1.-(1.-vU.y)*${H.toFixed(2)}/${(H-Y0).toFixed(2)})+${(Y0/(H-Y0)).toFixed(5)}, on=0.;
        if(y>0.&&y<1.&&uSay.z>0.){ float bob=uTime>0.?sin(uTime*2.6)*.022:0.; on=max(texture2D(k2,vec2(vU.x,y)).r,texture2D(k2,vec2(vU.x,clamp(y+bob,.01,.99))).g)*d; }
        float ink=max(k.r*a,max(k.g*a*(1.-b),k.b*b*(1.-d)))*vF*uInk; on*=uInk; c=mix(c,vec3(.020,.050,.072),ink*.97); c=mix(c,mix(vec3(.020,.050,.072),vec3(.52,.075,.030),uHot),on*vF*.97);
        c*=1.-.36*abs(uTurn)-.12*uTurn; vec3 n=normalize(vN); if(dot(n,cameraPosition-vW)<0.)n=-n; vec3 o=relight(c,vW,n); o=mix(o,c*vec3(1.18,.89,.57),smoothstep(.36,.56,uNight)*.58);
        gl_FragColor=vec4(aerial(o,distance(vW,cameraPosition)*.6),1.);
        #include <colorspace_fragment>
      }` })));
    // red beam along the top with lifted copper-capped ends, a sill along the bottom, posts at the two outer sides
    { const l=x0-mid,e=x1-mid,f=new Geo(70+L),X=.24, path=L===0?[[l-X,.17,0],[l+.12,.05,0],[l+.8,.015,0],[e+.003,.01,0]]:L===4?[[l-.003,.01,0],[e-.8,.015,0],[e-.12,.05,0],[e+X,.17,0]]:[[l-.003,.01,0],[e+.003,.01,0]];
      f.sweep(path,rect(.15,.29,.04),{mat:'verm',tone:.1}); f.sweep(path.map(q=>[q[0],q[1]+.18,q[2]]),rect(.17,.08,.02),{mat:'dark'}); f.beam([l-.003,-H,0],[e+.003,-H,0],.15,.17,{mat:'wood'});
      for(const q of[-1,1]){ if(L!==(q<0?0:4))continue; const x=q<0?l:e; f.post(x-q*.03,0,-H-.13,-.06,.17,{mat:'wood',lean:[0,0]}); f.box(x+q*(X-.03),.165,0,.09,.36,.18,{mat:'copper'}) }
      const o=done(f,'leaf-fin',{map:128}); G.add(o); o.traverse(q=>{ const mt=q.material; if(!mt)return; mt.uniforms.uTop=uTop; mt.fragmentShader=mt.fragmentShader.replace('void main(){',`uniform float uTop; void main(){ if(vO.y+uTop>${RIM.toFixed(2)})discard;`); mt.needsUpdate=true }) }
    S.add(G); leaves.push({G,uTurn,w:x1-x0,s:L%2?-1:1}) }
  /* zigzag the leaves by angle a: 0 is flat, a quarter turn is a closed stack. Returns the outer folds, where the ropes tie on */
  const fold=a=>{ const C=Math.cos(a),Z=Math.sin(a),pt=[[0,0]]; leaves.forEach((l,i)=>pt.push([pt[i][0]+l.w*C,pt[i][1]+l.s*l.w*Z])); const ox=(pt[2][0]+pt[3][0])/2,oz=(pt[2][1]+pt[3][1])/2; leaves.forEach((l,i)=>{ l.G.position.set((pt[i][0]+pt[i+1][0])/2-ox,0,(pt[i][1]+pt[i+1][1])/2-oz); l.G.rotation.y=-l.s*a; l.uTurn.value=l.s*Z }); return [[pt[1][0]-ox,pt[1][1]-oz],[pt[4][0]-ox,pt[4][1]-oz]] };
  let clock=0,last=1e9; const show=t=>uni.uSay.value.set(smooth(WHEN[0],WHEN[0]+1.3,t),smooth(WHEN[1],WHEN[1]+1,t),smooth(WHEN[2],WHEN[2]+1,t));
  /* the same words again on a sheet laid over the picture at the screen's full sharpness, pinned to the board by the camera's own sums.
     It is what you read while the board hangs open; the painted words take over as soon as it moves off.
     Each line is lettered once, ahead of time (sheet), while the board is still unfolding. Brushing it on, wiping it off and colouring it only lays that finished picture down again,
     and the arrow is a small picture of its own that the browser moves: painting the letters afresh for every picture made a big screen stutter */
  const P4=new THREE.Matrix4(), Q4=new THREE.Matrix4(), pc=document.createElement('div'), MID=2.02, LINE=[0,MID,MID,MID], tall=[MID,H-MID], AR=[X-.5,2.9,1,.6]; pc.className='letters'; pc.setAttribute('aria-hidden','true'); document.getElementById('scene').after(pc);
  const leaf=()=>{ const [c,g]=canvas(4,4); c.style.cssText='position:absolute;left:0;top:0'; pc.append(c); return{c,g,key:''} }, top_=leaf(), low=leaf(), arrow=leaf(), [tc,tg]=canvas(4,4), sheet_=[]; arrow.c.style.willChange='transform'; let on=0,cw=0,ch=0,k_=1,dens=0,todo=[],was_=0;
  const rgb=(c,a)=>`rgba(${c.map(Math.round)},${a})`, mix=(a,b,t)=>a.map((q,i)=>q+(b[i]-q)*t);
  /* a line's colour part-way through being brushed on, or (out) off again */
  const wet=(c,t,out)=>{ if(t<=0)return out?rgb(c,1):null; if(t>=1)return out?null:rgb(c,1); const x=(t*1.2-.1)*W, g=tg.createLinearGradient(x-.05*W,0,x+.05*W,0); g.addColorStop(out?1:0,rgb(c,1)); g.addColorStop(out?0:1,rgb(c,0)); return g };
  const ready=i=>{ const up=i===4?AR[1]:LINE[i], [c,g]=canvas(Math.max(1,Math.round((i===4?AR[2]:W)*k_)),Math.max(1,Math.round((i===4?AR[3]:tall[i?1:0])*k_))); g.setTransform(k_,0,0,k_,i===4?-AR[0]*k_:0,-up*k_); letter(g,j=>j===i?'#fff':null); sheet_[i]=c };
  const lay=(l,up,list)=>{ const g=l.g, w=l.c.width, h=l.c.height; g.clearRect(0,0,w,h); if(tc.width<w||tc.height<h){tc.width=w;tc.height=h} for(const[i,f]of list){ if(!f)continue; tg.setTransform(1,0,0,1,0,0); tg.globalCompositeOperation='source-over'; tg.clearRect(0,0,w,h); tg.drawImage(sheet_[i],0,0); tg.globalCompositeOperation='source-in'; tg.setTransform(k_,0,0,k_,0,0); tg.fillStyle=f; tg.fillRect(0,0,W+1,H); g.drawImage(tc,0,0,w,h,0,0,w,h) } };
  const crisp=(want,dt,cam,wd,ht,soon)=>{ on=clamp(on+(want?dt:-dt)/.12); uni.uInk.value=on>=1?0:1; pc.style.opacity=on; pc.style.visibility=on?'visible':'hidden'; if(!on&&!soon)return;
    // board units -> screen pixels, as one matrix for the browser to apply
    P4.set(wd/2,0,0,wd/2, 0,-ht/2,0,ht/2, 0,0,1,0, 0,0,0,1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(S.matrixWorld);
    const at=(x,y)=>{const e=P4.elements,q=e[3]*x+e[7]*y+e[15];return[(e[0]*x+e[4]*y+e[12])/q,(e[1]*x+e[5]*y+e[13])/q]}, a=at(-W/2,-H/2), b=at(W/2,-H/2), size=Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])), dpr=devicePixelRatio||1, o=Math.min(4,dpr*(dpr<1.5?1.5:1.25)), calm_=Math.abs(size-was_)<=was_*.004; was_=size;
    if(!want&&on||!on&&!calm_&&!todo.length)return;   // fading away, or still coming nearer: nothing is lettered for a size that will not last
    if(Math.abs(size-cw)>cw*.04||dens!==o){ cw=size;ch=Math.round(size*H/W);dens=o;k_=cw*o/W; pc.style.width=cw+'px';pc.style.height=ch+'px'; const u=cw/W; for(const[l,x,y,w,h]of[[top_,0,0,W,tall[0]],[low,0,MID,W,tall[1]],[arrow,...AR]]){ l.c.width=Math.max(1,Math.round(w*k_));l.c.height=Math.max(1,Math.round(h*k_)); l.c.style.left=x*u+'px';l.c.style.top=y*u+'px';l.c.style.width=w*u+'px';l.c.style.height=h*u+'px'; l.key='' } todo=[0,1,2,3,4] }
    if(!on){ if(todo.length)ready(todo.shift()); return } while(todo.length)ready(todo.shift());   // one line to a picture while there is time
    P4.multiply(Q4.set(W/cw,0,0,-W/2, 0,-H/ch,0,0, 0,0,1,.046, 0,0,0,1)); const e=P4.elements; e[2]=e[6]=e[14]=0;e[8]=e[9]=e[11]=0;e[10]=1; pc.style.transform=`matrix3d(${e.map(n=>+n.toFixed(9)).join()})`;
    const v=uni.uSay.value, n=+smooth(.2,.8,U.night.value).toFixed(2), h=+uni.uHot.value.toFixed(2), dark=mix([34,52,60],[52,42,36],n), warm=mix(dark,mix([170,62,40],[150,52,30],n),h), f3=q=>q.toFixed(3);
    let k=f3(v.x)+n; if(k!==top_.key){ top_.key=k; lay(top_,0,[[0,wet(dark,v.x)]]) }
    k=[v.x,v.y,v.z].map(f3).join()+n+(v.z>0?h:''); if(k!==low.key){ low.key=k; lay(low,MID,[[1,v.y>0?wet(dark,v.y,true):wet(dark,v.x)],[2,v.z>0?(v.y>0?wet(dark,v.z,true):null):wet(dark,v.y)],[3,wet(warm,v.z)]]) }
    const seen=v.z<=0?0:clamp((v.z*1.2-.1-.45)/.1); arrow.c.style.opacity=seen; if(seen){ k=n+','+h; if(k!==arrow.key){ arrow.key=k; lay(arrow,0,[[4,rgb(warm,1)]]) } arrow.c.style.transform=`translate3d(0,${calmly.matches?0:(-Math.sin(U.time.value*2.6)*.040*cw/W).toFixed(2)}px,0)` } };
  /* tell: brush the words on as time passes, or (still) change them with no movement for people who ask for less of it */
  return {o:S,fold,crisp,get said(){return clock>WHEN[2]+1.3},uInk:uni.uInk,hot:v=>{uni.uHot.value+=(v-uni.uHot.value)*.18},blank:()=>{clock=0;last=1e9;show(0)},tell:(dt,still)=>{const n=performance.now()/1000;clock+=Math.min(.3,Math.max(dt,n-last));last=n;if(still)uni.uSay.value.set(1,1,clock>WHEN[2]-WHEN[1]?1:0);else show(clock)}} }
/* a sail: cloth on both sides stretched over ribs. pts(u,v) -> [x,y,z] */
function sail(g,f,nu,nv,mat){ const G=[]; for(let i=0;i<=nu;i++){G.push([]);for(let j=0;j<=nv;j++)G[i].push(f(i/nu,j/nv))} const uv=(i,j)=>[i/nu*2,j/nv*2],m=()=>g.MIx[mat]; g.grid(G,{mat:m,uv,seed:.3}); g.grid(G.map(r=>r.map(p=>[p[0],p[1],p[2]-.02])),{mat:m,uv,seed:.3,flip:true}) }
import { MI } from './village.js'; Geo.prototype.MIx=MI;
const ring=(g,rx,rz,y,w,h,o)=>g.sweep(Array.from({length:33},(_,i)=>[Math.cos(i/32*TAU)*rx,y,Math.sin(i/32*TAU)*rz]),rect(w,h,.02),{cap:false,...o});
const porthole=(g,x,y,z,ry,k=1,rx=0)=>g.at(mat4(x,y,z,ry,Math.PI/2+rx),()=>{ g.lathe(0,0,0,[[0,.03*k],[.24*k,.03*k]].reverse(),14,{mat:'paper',v01:1}); g.lathe(0,0,0,[[.23*k,-.05],[.33*k,-.02],[.33*k,.07*k],[.24*k,.08*k],[.23*k,.03*k]],14,{mat:'wood'}); g.lights.push([x,y,z+.3,.5,.7]) });
function propeller(R,n=4){ const g=new Geo(55); g.at(mat4(0,0,0,0,Math.PI/2),()=>g.lathe(0,0,0,[[0,-.12],[.13,-.08],[.15,.06],[.07,.2],[0,.24]],10,{mat:'copper'})); for(let k=0;k<n;k++)g.at(mat4(0,0,0,0,0,k/n*TAU),()=>g.at(mat4(0,0,.02,0,1.05),()=>g.sweep([[.05,0,0],[R*.4,0,0],[R*.8,0,0],[R,0,0]],rect(.30*R,.035,0),{mat:'verm',taper:t=>[.55,1,.9,.4][Math.round(t*3)]}))); return done(g,'prop',{map:256}) }
/* chimney smoke: small cumulus that swell, drift back and thin out */
function smoke(at,n=7){ const G=new THREE.Group(),r=rng(4),m=painted({hi:'#fffdf4',lit:'#f3f7fb',mid:'#d8e6f4',shade:'#aec7e4',receive:false,brush:3}),base=new THREE.IcosahedronGeometry(.2,3),p=base.attributes.position; for(let i=0;i<p.count;i++){const a=v(p.getX(i),p.getY(i),p.getZ(i)),k=1+.16*Math.sin(a.x*19)*Math.cos(a.y*17+a.z*13);p.setXYZ(i,a.x*k,a.y*k,a.z*k)} base.computeVertexNormals();
  const L=[]; at.forEach((o,c)=>{for(let i=0;i<n;i++){const s=new THREE.Mesh(base,m);s.rotation.set(r()*6,r()*6,r()*6);G.add(s);L.push([s,o,i/n+c*.07,r.range(.8,1.2)])}}); G.userData.tick=(t,go)=>{for(const[s,o,f,k]of L){const u=(t*.16+f)%1,b=u*u*2.0+u*.3;s.position.set(o[0]-b*(1-go),o[1]+u*1.5*(1-go*.45),o[2]+Math.sin(u*5+f*9)*.12-b*2.1*go);s.scale.setScalar(k*(.6+u*2.7)*(1-smooth(.62,1,u))+.0001)}}; G.traverse(m=>m.layers.set(1)); return G }

/* ---------- 1. the wandering house ---------- */
function room(g,o,q){ const {w,d,h}=o,x=w/2,z=d/2,e=.34; // four walls, posts, a glowing window in front, a tiled gable roof with its ridge along x
  for(const [ry,L,dd,win] of [[0,x,z,1],[Math.PI,x,z,1],[Math.PI/2,z,x,2],[-Math.PI/2,z,x,2]]) face(g,ry,ry%Math.PI?Math.sign(ry)*x:0,0,ry===0?z:ry===Math.PI?-z:0,()=>{ plaster(g,-L,L,0,h,0,o.wall||'plaster'); boards(g,-L,L,0,h*.30,{mat:'wood'}); for(const p of[-L+.04,L-.04])g.post(p,.03,-.04,h+.04,.13); g.beam([-L-.05,h-.03,.04],[L+.05,h-.03,.04],.1,.13); g.beam([-L-.05,h*.32,.04],[L+.05,h*.32,.04],.08,.08);
      if(win){ const n=win===1?(o.wins||1):1; for(let k=0;k<n;k++){ const cx=(k-(n-1)/2)*L*2/n*.96,ww=Math.min(.40,L/n*.62); shoji(g,cx-ww,cx+ww,h*.40,h*.88,{z:.05,nx:3,ny:3}); g.box(cx,h*.38,.09,ww*2.3,.05,.12) } } });
  const H=o.rise||d*.42, R=(s)=>face(g,s?Math.PI:0,0,h,0,()=>tiles(g,-x-e,x+e,H,-.10,z+e,q)); R(0);R(1); g.beam([-x-e-.05,h+H+.05,0],[x+e+.05,h+H+.05,0],.2,.16,{mat:'tile'}); for(const s of[-1,1]){ g.box(s*(x+e+.03),h+H+.12,0,.12,.3,.26,{mat:'tile'}); const X=s*(x-.02); g.quad(...[[X,h,-z],[X,h,z],[X,h+H-.05,0],[X,h+H-.05,0]].map(p=>g.v(p,[s,0,0],p[2],p[1],.4,MI.plaster,0))); g.lights.push([0,h*.6,z+.5,.35,.9]) } }
const PX=3.35,PY=-.72, HANG=-2.00;   // engine pods; how low the open board hangs
function wanderer(q){ const G=new THREE.Group(),g=new Geo(881),r=g.r; g.sc=true;
  g.at(mat4(0,0,0).scale(v(1.52,1,1.02)),()=>g.lathe(0,0,0,[[0,-1.52],[.55,-1.45],[1.12,-1.16],[1.55,-.66],[1.76,-.1],[1.76,.18],[1.62,.30],[0,.30]],34,{mat:'copper'})); ring(g,2.70,1.82,.04,.12,.22,{mat:'verm'}); ring(g,2.44,1.64,-.60,.07,.10,{mat:'wood'}); ring(g,2.62,1.76,.30,.5,.08,{mat:'deck'});
  for(let i=0;i<11;i++){const a=.16+i/10*(Math.PI-.32); g.sweep([0,.25,.5,.75,1].map(t=>{const e=lerp(.05,1.32,t),c=Math.cos(e);return[Math.cos(a)*2.70*c,-1.50*Math.sin(e)-.02,Math.sin(a)*1.83*c]}),rect(.07,.05,0),{mat:'wood',up:[Math.cos(a),-.4,Math.sin(a)],cap:false})}
  for(const a of[.95,1.57,2.19])porthole(g,Math.cos(a)*2.58,-.28,Math.sin(a)*1.78,Math.PI/2-a,.9,.22);
  g.at(mat4(-.15,.32,0,0,0,.014),()=>room(g,{w:3.6,d:2.3,h:1.22,wins:3},q));
  g.at(mat4(-2.12,.75,.12,.10,0,.06),()=>{ room(g,{w:1.15,d:1.25,h:1.12,rise:.62},q); for(const z of[-.4,.4])g.beam([-.45,0,z],[.55,-.62,z],.09,.09) });
  g.at(mat4(.42,2.12,-.05,-.12,0,-.05),()=>room(g,{w:2.15,d:1.6,h:.98,wins:2},q));
  g.at(mat4(-1.10,2.08,.05,.22,0,.07),()=>room(g,{w:.92,d:.95,h:.82,rise:.62},q));
  g.at(mat4(.30,3.52,0,.2,0,.05),()=>{ room(g,{w:.95,d:.9,h:.74,rise:.6},q); g.pole([0,1.3,0],[.02,2.0,0],.025,{mat:'dark'}); });
  const ch=[[1.72,3.0,-.35,.18,1.25],[-1.75,2.2,-.5,.14,1.0]]; for(const[x,y,z,k,h]of ch){ g.pole(0,0,k,{path:[[x,y-1.1,z],[x+.03,y,z],[x+.16,y+h*.55,z],[x+.10,y+h,z]],mat:'stone',seg:9,up:[0,0,1]}); g.lathe(x+.10,y+h,z,[[k,-.02],[k*1.45,.04],[k*1.45,.14],[k*.8,.16]],10,{mat:'copper'}) }
  g.at(mat4(2.35,.36,.55),()=>{ for(let i=0;i<4;i++)g.post(-.35+i*.24,.62,0,.5,.05); g.beam([-.45,.5,.62],[.5,.5,.62],.07,.06) }); lantern(g,2.75,.95,1.05,1.15,q); g.pole(0,0,.03,{path:[[2.2,.4,1.0],[2.35,1.45,1.02],[2.75,1.5,1.05]],mat:'wood',up:[0,0,1]});
  // stern: round windows, a lamp and the shaft of the big propeller
  for(const a of[-.95,-2.19])porthole(g,Math.cos(a)*2.58,-.28,Math.sin(a)*1.78,Math.PI/2-a,.9,.22); g.pole([0,-.35,-1.6],[0,-.35,-2.42],.13,{mat:'copper'}); for(const s of[-1,1])g.beam([s*.9,.1,-1.6],[s*.12,-.35,-2.2],.08,.08,{mat:'wood'});
  // two engine pods on struts, one each side
  for(const s of[-1,1]){ const x=s*PX; g.pole([s*2.05,-.62,.35],[x,PY,.42],.055,{mat:'wood'}); g.pole([s*2.3,.02,.3],[x,PY+.08,.42],.04,{mat:'wood'}); g.at(mat4(x,PY,.35,0,Math.PI/2),()=>g.lathe(0,0,0,[[0,-.62],[.10,-.56],[.20,-.25],[.23,.10],[.17,.34],[0,.36]],14,{mat:'copper'})) }
  // the hold under the keel, where the folded board is kept
  for(const z of[-1.50,1.50])g.box(0,-1.22,z,1.06,.98,.07,{mat:'wood'}); for(const x of[-.50,.50])g.box(x,-1.22,0,.07,.98,3.0,{mat:'deck'}); for(const z of[-1.52,1.52]){g.beam([-.58,-1.68,z],[.58,-1.68,z],.10,.10,{mat:'verm'});g.beam([-.56,-1.12,z],[.56,-1.12,z],.05,.05,{mat:'copper'})} for(const x of[-.53,.53])g.beam([x,-1.68,-1.52],[x,-1.68,1.52],.10,.10,{mat:'verm'}); g.box(0,-1.62,0,.94,.02,2.9,{mat:'dark'});
  G.add(done(g,'wanderer'));
  const bd=nameBoard(), S=bd.o; G.add(S);
  const ropes=[-1,1,0].map(s=>{ const r=new Geo(8+s); r.pole([0,0,0],[0,1,0],.035,{mat:'straw'}); const o=done(r,'rope-fin',{map:64}); G.add(o); return o });
  const doors=[-1,1].map(s=>{ const d=new Geo(60+s); d.box(-s*.24,0,0,.47,.05,2.7,{mat:'deck'}); for(const z of[-.9,.9])d.box(-s*.24,-.035,z,.45,.04,.09,{mat:'copper'}); const o=done(d,'door-fin',{map:64}); o.position.set(s*.49,-1.74,0); G.add(o); return o });
  const wings=[-1,1].map(s=>{ const w=new Geo(12+s); sail(w,(u,t)=>{const a=lerp(-.42,.62,t),R=u*2.35*(1-.14*Math.abs(Math.sin(t*Math.PI*4))*u);return[Math.cos(a)*R,Math.sin(a)*R,Math.sin(u*2.2)*.16]},6,16,'plaster'); for(let i=0;i<5;i++){const a=lerp(-.42,.62,i/4);w.sweep([0,.33,.66,1].map(u=>[Math.cos(a)*u*2.42,Math.sin(a)*u*2.42,Math.sin(u*2.2)*.16+.03]),rect(.06,.06,0),{mat:'wood',taper:t=>1.3-t*.7})} const o=done(w,'fin',{map:256}); const h=new THREE.Group(); h.position.set(s*2.5,.1,-.15); h.scale.x=s; h.add(o); G.add(h); return h });
  const props=[[PX,PY,.80,.98,3,1],[-PX,PY,.80,.98,3,-1],[0,-.35,-2.5,1.3,4,1]].map(([x,y,z,R,n,s])=>{const p=propeller(R,n);p.position.set(x,y,z);if(z<0)p.rotation.y=Math.PI;G.add(p);return[p,s]});
  const sm=smoke(ch.map(([x,y,z,k,h])=>[x+.1,y+h+.15,z])); G.add(sm); const A=v(),B=v(),D=v(),UP=v(0,1,0); let spin=0,th=1.49,tv=0,open=false,soon=false;
  /* w: how far the board is put away: 0 hanging open, .5 folded shut, 1 up in the hold. go: how hard it is flying, 0 to 1. sw_: the sign's swing */
  const pose=(t,dt,w,go,swing,real,hot)=>{ wings.forEach((h,i)=>{const s=i?1:-1,a=t*(1.5+go*.0);h.rotation.z=s*(Math.sin(a)*(.15+.10*go)+.04);h.rotation.y=s*Math.sin(a-.7)*.18});
    spin+=dt*(4.2+go*9); for(const[p,s]of props)p.rotation.z=spin*s*(p.position.z<0?.7:1); sm.userData.tick(t,go);
    const lift=smooth(.5,.97,w), want=smooth(.03,.5,w)*1.49; if(dt){ tv+=((want-th)*150-15*tv)*dt; th=Math.min(1.49,th+tv*dt) } else th=want; const ends=bd.fold(th);
    open=w<.09&&Math.abs(th)<.12; if(w>.98)bd.blank(); if(open)bd.tell(real,!dt); bd.hot(hot?1:0);
    S.visible=w<.985; soon=w<.4; uTop.value=lerp(HANG,RIM+BD.H+.02,lift); S.position.set(0,uTop.value,0); S.rotation.z=swing*(1-smooth(.3,.6,w)); S.updateMatrix();
    ropes.forEach((r,i)=>{ const s=i-.5; r.visible=w<.985; if(i<2){ A.set(Math.sign(s)*2.36,-.66,0); B.set(ends[i][0],-.02,ends[i][1]) } else { A.set(0,-1.5,0); B.set(0,-.02,0) } B.applyMatrix4(S.matrix); if(i===2&&B.y>-1.7)r.visible=false; if(i<2&&lift>.55)r.visible=false; D.subVectors(B,A); const l=D.length(); r.position.copy(A); r.scale.set(1,Math.max(.01,l),1); r.quaternion.setFromUnitVectors(UP,D.divideScalar(l||1)) });
    const gape=smooth(.40,.53,w)*(1-smooth(.95,1,w)); doors.forEach((d,i)=>{d.rotation.z=(i?1:-1)*gape*1.85}) };
  /* where the open board sits on screen, as [left, top, right, bottom] in pixels, or null while it is folded */
  const box=(cam,wd,ht)=>{ if(!open)return null; const o=[1e9,1e9,-1e9,-1e9]; for(const x of[-BD.W/2,BD.W/2])for(const y of[0,-BD.H]){ A.set(x,y,0).applyMatrix4(S.matrixWorld).project(cam); const X=(A.x+1)/2*wd,Y=(1-A.y)/2*ht; o[0]=Math.min(o[0],X);o[1]=Math.min(o[1],Y);o[2]=Math.max(o[2],X);o[3]=Math.max(o[3],Y) } return o };
  /* sharp: lay the full-sharpness words over the board. steady: it is hanging open and going nowhere */
  const sharp=(steady,dt,cam,wd,ht,ok)=>bd.crisp(steady&&open,dt,cam,wd,ht,ok&&soon);
  /* the pond mirrors the painted words, so they are put back for the moment its reflection is drawn */
  let ink=1; const mirror=v=>{ if(v){ink=bd.uInk.value;bd.uInk.value=1}else bd.uInk.value=ink };
  return {o:G,pose,box,sharp,mirror,get said(){return bd.said}} }

/* where it is, and how it gets there. u is the distance along the way out: 0 at home, OUT far off over the mountains.
   Scrolling only tells it to go (or, at the top of the page, to come back): the way it takes hangs in the landscape and the pace is its own. It only ever moves the way it is facing, so it turns round first. */
export async function createShip({q,small,cam:lens,calm,home}){ let cam=lens;   // the eye it keeps its place by. While you turn to the station that is where you stood, so it stays by the pond and does not come along
  await Promise.all([document.fonts.load(`600 80px ${SERIF}`,NAME),document.fonts.load(`600 40px ${SANS}`,SAY.join(''))]);
  const M=wanderer(q), G=new THREE.Group(), A=v(), B=v(), PI=Math.PI; G.add(M.o); G.name='ship';
  /* far off, it is drawn as if a little nearer than it is, so drifting clouds pass behind it and it is never lost to view */
  let near=1; const air={value:new THREE.Vector2(60,640)};   // and the haze is kept thin enough to pick it out against the snow
  G.traverse(m=>{ if(!m.isMesh)return; if(m.material.uniforms?.uHazeRange)m.material.uniforms.uHazeRange=air; const f=m.onBeforeRender; m.onBeforeRender=function(r,...a){f.call(this,r,...a);r.getContext().depthRange(0,near)}; m.onAfterRender=r=>r.getContext().depthRange(0,1) });
  let u=null,vel=0,yaw=0,yv=0,w=0,dir=-1,go=0,sg=0,sv=0,rest=.8,come=-1,bank=0,wasX=null,gone=false,wasP=null,ease=0; const OUT=1.5, FROM=1.22, FLIGHT=3.4;   // the first arrival: how far out it is when the curtain goes up, and how long it takes to reach you
  /* its places are measured from where you stand when the page opens, never from where you are now */
  const base=new THREE.PerspectiveCamera(); base.rotation.order='YXZ'; const onScreen=(o,x,y,d)=>{const T=Math.tan(lens.fov*PI/360);return o.set(x*T*lens.aspect*d,y*T*d,-d).applyQuaternion(base.quaternion).add(base.position)};
  /* at home it keeps clear of the menu: on a low window it is drawn a little smaller, standing on the same spot over the bridge */
  const HI=5.65, LO=-5.9; let fit=1,drop=0,fitKey=''; const clear=(y,z,s)=>{ const key=[innerWidth,innerHeight,lens.fov].join(); if(key===fitKey)return; fitKey=key; const bar=document.querySelector('body>nav')?.offsetHeight||50, top=parseFloat(getComputedStyle(document.querySelector('body>nav')||document.body).top)||18, c=home(), a=c.pitch+Math.atan((1-2*(top+bar+14)/innerHeight)*Math.tan(lens.fov*PI/360));
    const foot=y+LO*s, k=Math.min(s,Math.max(s*.6,(c.y+Math.tan(a)*(c.z-z)-.34-foot)/(HI-LO))); fit=k/s; drop=foot-LO*k-y };
  const tick=(t,dt,p,k,mx,hot)=>{ const tall=lens.aspect<.8, h=home(); base.position.set(h.x,h.y,h.z); base.rotation.set(h.pitch,h.yaw,0);
    { const dp=wasP===null?0:p-wasP; wasP=p; if(!gone&&(p>.006&&dp>0||p>.12))gone=true; else if(gone&&(p<.003||p<.12&&dp<-.0004))gone=false } const tgt=gone?OUT:0;
    if(u===null||calm){ u=tgt;vel=0;yv=0;w=calm&&tgt<=0?0:1;dir=tgt>0?1:-1;yaw=dir>0?PI:0; if(!calm&&tgt<=0){come=0;u=FROM;yaw=0} }
    else if(come>=0&&tgt<=0){ if(dt){ come+=dt; const k=clamp(come/FLIGHT), was=u; u=FROM*Math.pow(1-Math.pow(k,1.35),2.4); vel=(u-was)/dt; if(k>.76)w=clamp(w-dt/1.35); if(k>=1){come=-1;u=0;vel=0;rest=0} } }   // in from the mountains: gently off while the curtain lifts, slowing as it nears, and the board starts down as it settles
    else { come=-1; const e=tgt-u; if(tgt<=0&&u<.03)dir=-1; else if(Math.abs(e)>.03||(tgt<=0&&e<0))dir=e>0?1:-1;
      const away=tgt>0||u>.035||Math.abs(yaw)>.4; if(!away&&rest>0)rest-=dt; else w=clamp(w+dt/(away?1.15:-1.9));
      const to=dir>0?PI:0; yv+=((to-yaw)*7-5*yv)*dt; yaw+=yv*dt;
      const face=smooth(.25,.95,Math.cos(yaw-(dir>0?PI:0)))*(dir>0&&u<.03?smooth(.4,.9,w):1), want=clamp(e*1.1,-.34,.42)*face; vel+=(want-vel)*(1-Math.exp(-dt*(vel*want<0||face<.5?5:2.4))); u=Math.max(0,u+vel*dt) }
    go+=(clamp(Math.abs(vel)*3.2+Math.abs(yv)*.35)-go)*(1-Math.exp(-dt*3));
    const n=calm?0:1, far=smooth(0,.6,u), d0=small?22.5:22, d=d0*Math.pow(8,Math.min(u,1)+Math.max(0,u-1)*.75);
    // at home, over the bridge; the spot walks in with you so it is never left behind
    { const y=small?9.5:tall?9.05:6.95; clear(y,-6,small?.73:tall?.80:.68); A.set(small?1.85:tall?0:.15,y+drop,-6) }
    // the way out: a slow curve to the left, then away over the right-hand peaks. That is the gap between the trees
    const sx=-(tall?.10:.15)*Math.sin(PI*smooth(0,.62,u))+(tall?.24:.29)*smooth(.2,1,u), sy=lerp(tall?.46:.34,tall?.62:.66,smooth(0,.7,u)); onScreen(B,sx,sy,d); G.position.lerpVectors(A,B,smooth(0,.42,u)); /* the dip and the menu's edge belong to leaving: they come in gently, never the moment it arrives */ if(come>=0)ease=0; else if(w<=0)ease=1; else if(tgt>0)ease=Math.min(1,ease+dt/.9);
      if(come<0&&w>0&&!calm){ /* it dips away over the water before it climbs */ const es=smooth(0,1,ease); G.position.y-=es*(tall?1.5:1.7)*smooth(.1,.9,w)*(1-smooth(.18,.62,u));
      /* and as you walk in under it, it never rises into the menu */ const z=lens.position.z-G.position.z, bar=document.querySelector('body>nav')?.offsetHeight||50, e=lens.rotation.x+Math.atan((1-2*(bar+34)/innerHeight)*Math.tan(lens.fov*PI/360)), top=lens.position.y+Math.tan(e)*z-HI*G.scale.y, over=G.position.y-top; if(z>3&&z<120&&over>-1)G.position.y-=es*smooth(0,.3,w)*(over>1?over:(over+1)**2/4) }
    // on the way in it leans and turns into its own curve, and rights itself as it arrives
    if(dt){ const X=(G.position.x-base.position.x)/Math.max(1,base.position.z-G.position.z), vx=come>=0&&wasX!==null?(X-wasX)/dt:0; wasX=X; bank+=(clamp(vx*(tall?.7:.5),-.12,.12)-bank)*(1-Math.exp(-dt*3.2)) }
    { const e=G.position.distanceTo(lens.position); near=e>27?(1-lens.near/27)/(1-lens.near/e):1 }
    // afloat: slow, uneven drift that never quite repeats
    const m=n*Math.min(3,d/d0)*.8+n*.2; G.position.x+=(Math.sin(t*.37)*.30+Math.sin(t*.21+2)*.17)*m; G.position.y+=(Math.sin(t*.80)*.16+Math.sin(t*.47+1)*.11)*m; G.position.z+=Math.sin(t*.29)*.3*n;
    const roll=(Math.sin(t*.63+.6)*.026+Math.sin(t*.34)*.014)*n-yv*.05-bank; sv+=(-sg*7-1.5*sv-roll*4.2+Math.sin(t*1.3)*.05*n)*dt; sg+=sv*dt;
    G.rotation.set((Math.sin(t*.55)*.02)*n+Math.abs(vel)*.22,yaw+(Math.sin(t*.31)*.085+Math.sin(t*.19+1)*.05)*n+mx*.05*(1-far)+bank*1.5-.42*far*(1-smooth(1.1,1.4,u)*.4),roll,'YXZ');
    G.scale.setScalar((small?.73:tall?.80:.68)*lerp(fit,1,smooth(0,.42,u))*(1+1.35*smooth(.25,1.1,u)+.5*smooth(1,1.42,u))*Math.max(.001,1-smooth(1.24,1.47,u))); M.o.visible=u<1.465; M.pose(calm?1.2:t,calm?0:dt,w,go,calm?0:sg,dt,hot) };
  return {o:G,tick,moor:on=>{ cam=on?lens.clone():lens },box:M.box,mirror:M.mirror,sharp:(dt,wd,ht,ok=true)=>M.sharp(ok&&w<=0,dt,cam,wd,ht,ok&&!gone),get said(){return calm||M.said},state:()=>({u,w,yaw,dir,vel,go})} }
