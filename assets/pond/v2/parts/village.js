// Architecture for the pond scene: bridge, thatched cottages, stone lantern, pagoda, torii.
// Every building is ONE mesh / ONE draw call. Material is chosen per vertex (table MAT below), occlusion and lamp glow are
// baked into vertices at build time, and the sun's cast shadow is rendered once into a small per-building depth map on first draw.
import { THREE, PAL, SUN, U, GLSL, uniforms, rng, noise, fbm, clamp, lerp, smooth } from '../kit.js'; import { later } from './ahead.js';

// ---------- materials: hi / lit / mid / shade ----------
const MAT = {
  wood:[ '#ecc6a0','#c3946f','#94705f','#5b5068' ], thatch:[ '#fff0bd','#ecd08f','#c7a26c','#8a7079' ],
  plaster:[ '#fffaea','#f6ead0','#d9cdbf','#97a1b6' ], paper:[ '#fffbe2','#ffefbf','#ffd890','#f7b871' ],
  tile:[ '#eaf5f6','#b2cbd6','#7d9cb2','#516a8c' ], stone:[ '#f6ecd6','#cfcfc5','#9fadb1','#637b90' ],
  copper:[ '#e6f8dd','#a5d8bf','#66a89f','#3f7084' ], verm:[ '#ffc9a6','#ef8768','#d3604f','#8a4662' ],
  deck:[ '#ffe9c4','#ecc294','#c08e70','#74607a' ], straw:[ '#f8e2a8','#d8b67c','#a98660','#6c5d6d' ],
  green:[ '#e8f7a0','#a9d968','#63b266','#2f7f6c' ], dark:[ '#6d5560','#5d4a58','#4a4056','#38384f' ],
  indigo:[ '#a9c8e8','#6f9bcd','#4a74ae','#38538a' ], cut:[ '#fff1cf','#f5d8a4','#d8ac7c','#927684' ],
  clay:[ '#ffd6b0','#e0a37e','#b87862','#77546a' ], pink:[ '#fff0f3','#fbcfdc','#f0a3be','#b981b4' ],
  // enamel and metal, for the train: smooth, with no grain
  yellow:[ '#fff2a8','#fdd557','#efb33a','#c98544' ], steel:[ '#fbfdfb','#d3dcdf','#a7b4be','#6f7e97' ], mask:[ '#66708a','#454e66','#343b54','#282c45' ], glass:[ '#e4f4fb','#a8cbe4','#7a9fc8','#566fa3' ], floor:[ '#dfe5e8','#bcc7d0','#929fb0','#68748e' ],
  // soft things in the train: woven seat covers, hide straps
  fabric:[ '#8fb4dc','#5584be','#3b629f','#2c477c' ], leather:[ '#e2b07c','#b97b4c','#8c5638','#5e3b36' ], panel:[ '#232838','#191d2a','#141722','#0f121b' ],
};
const MI = {}, FLAT = []; Object.keys(MAT).forEach((k,i)=>{ MI[k]=i; MAT[k].forEach(c=>FLAT.push(new THREE.Color(c))) });
const NM = FLAT.length;

function material(){ return new THREE.ShaderMaterial({ side:THREE.FrontSide,
  uniforms:uniforms({ uPal:{value:FLAT}, uSh:{value:null}, uShM:{value:new THREE.Matrix4()}, uShOn:{value:0}, uTexel:{value:1/1024}, uWater:{value:0}, uAge:{value:.3}, uGlow:{value:0}, uCut:{value:-1e4} }),
  vertexShader:`attribute vec4 aG; attribute vec3 aT; uniform vec3 uPal[${NM}];
    varying vec3 vN,vNo,vW,vO,cHi,cLit,cMid,cSh,vT; varying vec4 vG;
    void main(){ vO=position; vNo=normal; vG=aG; vT=aT; int m=int(aT.x+.5)*4; cHi=uPal[m]; cLit=uPal[m+1]; cMid=uPal[m+2]; cSh=uPal[m+3];
      vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader:GLSL+`uniform sampler2D uSh; uniform mat4 uShM; uniform float uShOn,uTexel,uWater,uAge,uGlow,uCut;
    varying vec3 vN,vNo,vW,vO,cHi,cLit,cMid,cSh,vT; varying vec4 vG;
    float castSun(vec3 n){ if(uShOn<.5)return 1.; vec3 p=(uShM*vec4(vO+n*.045,1.)).xyz*.5+.5; p.xy+=(vec2(vnoise(vO.xz*5.+vO.y*4.),vnoise(vO.zy*5.+vO.x*4.+5.))-.5)*uTexel*4.;
      float z=p.z-.004; vec2 t=p.xy/uTexel-.5,f=fract(t); t=(floor(t)+.5)*uTexel; vec2 e=vec2(uTexel,0.); vec4 d=step(vec4(z),vec4(texture2D(uSh,t).r,texture2D(uSh,t+e.xy).r,texture2D(uSh,t+e.yx).r,texture2D(uSh,t+e.xx).r)); return smoothstep(.15,.85,mix(mix(d.x,d.y,f.x),mix(d.z,d.w,f.x),f.y)); }
    void main(){ if(vO.z<uCut)discard;
      int m=int(vT.x+.5); vec3 n=normalize(vN); vec2 g=vG.xy; float sd=vG.z*41., ao=vG.w, tone=vT.y, b, fine;
      bool thatch=m==${MI.thatch}||m==${MI.straw};
      if(thatch){ b=(fbm2(vec2(g.y*8.,g.x*.9))-.5)*.9+(fbm2(g*.55+3.)-.5)*.9; fine=vnoise(vec2(g.y*26.,g.x*2.2))-.5; if(m==${MI.straw}&&abs(n.y)<.75) b+=(vnoise(vec2(g.x*17.,g.y*1.1))-.5)*.55; }
      else if(m==${MI.stone}||m==${MI.plaster}||m==${MI.tile}||m==${MI.copper}||m==${MI.clay}){ b=(fbm2(g*2.3+sd)-.5); fine=vnoise(g*11.+sd)-.5; }
      else if(m>=${MI.yellow}){ b=(fbm2(g*vec2(.55,1.3)+sd)-.5)*.55; fine=0.; }
      else { b=(fbm2(vec2(g.x*1.1,g.y*9.)+sd)-.5)*(m==${MI.verm}?.85:.62); fine=vnoise(vec2(g.x*2.6,g.y*34.)+sd)-.5; if(m==${MI.deck}||m==${MI.wood}) fine*=2.1; }
      float s=castSun(normalize(vNo))*mix(.12,1.,treeShade(vW));
      float l=dot(n,uSun)*.5+.5+b*.26+fine*.09+tone*.12;
      if(m==0) l-=.03; if(m==${MI.thatch}){ float h=vO.y*2.5+(fbm2(vO.xz*.8)-.5)*1.7,f=fract(h); l-=.17-(fbm2(vO.xz*.55+vO.y*.35+11.)-.5)*.42+.15*smoothstep(.62,.98,f)*(1.-smoothstep(.985,1.,f))*smoothstep(.35,.6,vnoise(vec2(g.y*1.3,floor(h)*3.))) ; }
      l=mix(min(l*.72,.60)+n.y*.04,l,s)-(1.-ao)*.30;
      float e=.035+fwidth(l)*.6;
      vec3 c=mix(cSh,cMid,smoothstep(.40-e,.40+e,l)); c=mix(c,cLit,smoothstep(.63-e,.63+e,l)); c=mix(c,cHi,smoothstep(.88-e,.88+e,l));
      c*=1.+b*.12+tone*.10; c*=mix(vec3(1.),vec3(1.05,1.01,.94),step(.63,l)*.5);
      c*=mix(vec3(.50,.52,.72),vec3(1.),smoothstep(.0,.85,ao));                 // cool occlusion, never black
      if(m==${MI.thatch}){ float mo=smoothstep(.655,.69,fbm2(vO.xz*vec2(1.2,1.9)+vec2(7.,vO.y*2.2))+b*.12); c=mix(c,mix(vec3(.12,.27,.17),vec3(.36,.52,.13),smoothstep(.42,.62,l)),mo*.72); }
      if(m==${MI.stone}){ float mo=smoothstep(.52,.58,n.y*.60+b*1.5); c=mix(c,mix(vec3(.16,.36,.26),vec3(.42,.60,.22),smoothstep(.45,.7,l)),mo*.75); }
      if(m==${MI.fabric}){ vec2 q=g*vec2(92.); vec2 f=abs(fract(q)-.5); float k=1.-smoothstep(.25,.7,max(fwidth(q.x),fwidth(q.y))), up=mod(floor(q.x)+floor(q.y),2.); c*=1.+k*((up<.5?f.x:f.y)-.25)*.55; vec2 d=fract(g*vec2(11.5)+vec2(0.,floor(g.x*11.5)*.5))-.5; float dot_=1.-smoothstep(.10,.15,length(d)); c=mix(c,mix(cMid,cHi,smoothstep(.40,.75,l))*1.04,dot_*.55); }   // a woven cover with a small dotted pattern
      if(m==${MI.leather}) c*=1.+(vnoise(g*60.+sd)-.5)*.14;
      if(m==${MI.verm}){ float wr=smoothstep(.74-uAge*.22,.80-uAge*.18,fbm2(vec2(g.x*1.7,g.y*13.)+sd*.7)+fine*.10); c=mix(c,mix(vec3(.30,.17,.19),vec3(.86,.47,.33),smoothstep(.38,.70,l)),wr*(.35+uAge*.4)); }
      if(m==${MI.stone}){ float sp=vnoise(g*38.+sd); c*=1.+(step(.80,sp)-step(sp,.16))*.07; }
      if(m==${MI.copper}) c=mix(c,vec3(.50,.27,.16)*(.6+l*.7),smoothstep(.56,.70,fbm2(g*3.+9.))*.35);
      if(m==${MI.paper}){ float t=vG.y; c=mix(cSh,cLit,smoothstep(-.25,.55,t+b*.3)); c=mix(c,cHi,smoothstep(.3,1.,s)*.55); c*=1.+fine*.05; c*=mix(vec3(.93,.86,.82),vec3(1.),smoothstep(.1,.7,ao)); }
      else c=mix(c,c*vec3(1.22,1.05,.84)+vec3(.085,.036,.004),clamp(vT.z,0.,1.)*(1.-s*.75));
      if(uWater>.5){                                                              // over water: teal bounce, light ripples, tide mark
        float up=smoothstep(.1,-.7,n.y)*smoothstep(2.6,.0,vO.y); c=mix(c,c*vec3(.82,1.06,1.12)+vec3(.0,.035,.045),up*.8);
        vec2 r=vO.xz*2.2+vO.y*1.3+vec2(uTime*.22,-uTime*.17)*uWind; float k=abs(vnoise(r)+vnoise(r*1.9+4.-uTime*.13*uWind)-1.);
        c+=vec3(.26,.34,.28)*smoothstep(.20,.03,k)*(1.-s)*smoothstep(.1,-.6,n.y)*smoothstep(2.4,.4,vO.y)*.5;
        float wl=smoothstep(.34,.10,vO.y+b*.25); c=mix(c,c*vec3(.45,.66,.62)+vec3(.01,.05,.03),wl*.8); }
      if(m==${MI.panel}){ float q=fract((vO.x*.9+vO.y*1.6)*.55+.2); c=mix(cMid,cHi*1.5,(smoothstep(.0,.02,q-.30)*smoothstep(.0,.02,.46-q)+.6*smoothstep(.0,.02,q-.52)*smoothstep(.0,.02,.57-q))*.55); }   // black glass
      vec3 day=c; c=relight(shady(c,mix(.32,1.,s)),vW,n); if(m==${MI.verm})c+=day*vec3(.17,.02,.0)*uNight*uNight; if(m==${MI.yellow})c+=day*vec3(.36,.15,.0)*uNight*uNight;
      if(uNight>.3){                                                              // lamps behind the paper, lit one window after another through dusk
        float at=.40+.24*vG.z, on=smoothstep(at,at+.07,uNight), fl=1.+.035*sin(uTime*2.3+vG.z*50.)*sin(uTime*3.7+vG.z*20.);
        if(m==${MI.paper}){ float t=vG.y; vec3 e=mix(vec3(1.02,.40,.085),vec3(1.32,.80,.30),smoothstep(-.05,.45,t+b*.22)*(1.-.55*smoothstep(.45,1.1,t))); e=mix(e,vec3(1.55,1.22,.72),smoothstep(.55,1.,1.-abs(t-.40)*2.1+b*.3)*.55); c=mix(c,e*(.80+.20*ao)*(1.+fine*.08)*fl,on); }
        else { float w=clamp(vT.z,0.,1.)*smoothstep(.42,.60,uNight); if(m!=${MI.panel})c+=day*vec3(1.75,.82,.27)*w*fl; }
        if(uGlow>.5&&m==${MI.dark}){ float p=smoothstep(.52,.72,uNight); c=mix(c,vec3(.95,.42,.12)*(.55+.45*vnoise(vO.xy*1.7+vO.z)),p*.8); }
      }
      gl_FragColor=vec4(aerial(c,distance(vW,cameraPosition)),1.);
      #include <colorspace_fragment>
    }` }); }

// ---------- geometry builder ----------
const X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], nrm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return[a[0]/l,a[1]/l,a[2]/l]}, sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
// soft shadows where surfaces meet (a walk through a coarse grid of the building) and the glow of its lamps. Plain numbers only: parts/ahead.js runs it on another core
export function shadeIn({n,P,N,G,T,I,vox,q4:Q4,fix:Fx,lights:Li},o){ const h=o.cell||.15; let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]; for(let i=0;i<n;i++)for(let c=0;c<3;c++){const v=P[i*3+c];if(v<lo[c])lo[c]=v;if(v>hi[c])hi[c]=v}
    const g0=o.ground??0,reach=o.reach||6,floor=o.floorAO??.5,ih=1/h,pad=reach+3,x0=lo[0]-pad*h,y0=lo[1]-pad*h,z0=lo[2]-pad*h,dx=Math.ceil((hi[0]-x0)*ih)+pad,dy=Math.ceil((hi[1]-y0)*ih)+pad,dxy=dx*dy,V=new Uint8Array(dxy*(Math.ceil((hi[2]-z0)*ih)+pad));
    for(let m=0;m<vox.length;m++){ const t=vox[m],a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3,px=(P[a]-x0)*ih,py=(P[a+1]-y0)*ih,pz=(P[a+2]-z0)*ih,ux=(P[b]-P[a])*ih,uy=(P[b+1]-P[a+1])*ih,uz=(P[b+2]-P[a+2])*ih,vx=(P[c]-P[a])*ih,vy=(P[c+1]-P[a+1])*ih,vz=(P[c+2]-P[a+2])*ih,L1=Math.ceil(Math.sqrt(ux*ux+uy*uy+uz*uz)*1.2)+1,L2=Math.ceil(Math.sqrt(vx*vx+vy*vy+vz*vz)*1.2)+1;
      for(let i=0;i<=L1;i++){const s=i/L1,J=Math.ceil(L2*(1-s));for(let j=0;j<=J;j++){const q=J?j/J*(1-s):0;V[((px+ux*s+vx*q)|0)+dx*((py+uy*s+vy*q)|0)+dxy*((pz+uz*s+vz*q)|0)]=1}} }
    // ground plane counts as a soft occluder: mark it 2 where empty
    const gy=Math.floor((g0-.02-y0)*ih); if(gy>=0&&gy<dy)for(let k=gy*dx;k<V.length;k+=dxy)for(let i=0;i<dx;i++)if(!V[k+i])V[k+i]=2;
    const dX=[],dY=[],dZ=[],dO=[],dL=[];for(let x=-1;x<2;x++)for(let y=-1;y<2;y++)for(let z=-1;z<2;z++)if(x||y||z){const l=Math.hypot(x,y,z);dX.push(x/l);dY.push(y/l);dZ.push(z/l);dO.push(x+dx*y+dxy*z);dL.push(l*.8/reach)}
    const gain=o.ao??1.1; let qi=0;
    for(let i=0;i<n;i++){ const a=i*3; while(qi<Q4.length&&i>=Q4[qi][1])qi++; if(qi<Q4.length&&i>=Q4[qi][0]&&(i-Q4[qi][0])%4){G[i*4+3]=G[i*4-1];T[a+2]=T[a-1];continue}
      const nx=N[a],ny=N[a+1],nz=N[a+2],id=((P[a]-x0)*ih+nx*1.35|0)+dx*((P[a+1]-y0)*ih+ny*1.35|0)+dxy*((P[a+2]-z0)*ih+nz*1.35|0); let occ=0,W=0;
      for(let e=0;e<26;e++){const w=dX[e]*nx+dY[e]*ny+dZ[e]*nz;if(w<.3)continue;W+=w;let p=id;const st=dO[e],l=dL[e];for(let k=0;k*l<1;k++){const v=V[p];if(v){occ+=w*(v>1?floor*(1-k*l):1-k*l*.75);break}p+=st}}
      let ao=1-(W?occ/W:0)*gain,gl=0; for(const q of Li){const x=q[0]-P[a],y=q[1]-P[a+1],z=q[2]-P[a+2],l2=x*x+y*y+z*z,r2=q[4]*q[4];if(l2>r2*5)continue;const l=Math.sqrt(l2)||1;gl+=q[3]*clamp((x*nx+y*ny+z*nz)/l*.7+.45)*Math.exp(-l2/r2)}
      for(const f of Fx)if(i>=f[0]&&i<f[1]){ao=.62;gl=.9} G[i*4+3]=clamp(ao);T[a+2]=clamp(gl) }
  return {G,T} }
class Geo{
  constructor(seed){ this.r=rng(seed); this.P=new Float32Array(3*65536); this.N=new Float32Array(3*65536); this.G=new Float32Array(4*65536); this.T=new Float32Array(3*65536); this.I=[]; this.n=0; this.lights=[]; this.M=null; this.solid=true; this.vox=[]; this.fix=[]; this.q4=[] }
  grow(){ for(const k of ['P','N','G','T']){const a=new Float32Array(this[k].length*2);a.set(this[k]);this[k]=a} }
  v(p,n,u,w,seed,mat,tone){ if((this.n+1)*3>this.P.length)this.grow(); const i=this.n++; let[x,y,z]=p,[a,b,c]=n; const m=this.M;
    if(m){ const e=m.elements; [x,y,z]=[e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]]; [a,b,c]=[e[0]*a+e[4]*b+e[8]*c,e[1]*a+e[5]*b+e[9]*c,e[2]*a+e[6]*b+e[10]*c]; if(e[15]!==1||this.sc){const l=Math.hypot(a,b,c)||1;a/=l;b/=l;c/=l} }
    const P=this.P,N=this.N,j=i*3,k=i*4; P[j]=x;P[j+1]=y;P[j+2]=z;N[j]=a;N[j+1]=b;N[j+2]=c;this.G[k]=u;this.G[k+1]=w;this.G[k+2]=seed;this.G[k+3]=1;this.T[j]=mat;this.T[j+1]=tone;this.T[j+2]=0; return i }
  tri(a,b,c){ const P=this.P,N=this.N,i=a*3,j=b*3,k=c*3, ux=P[j]-P[i],uy=P[j+1]-P[i+1],uz=P[j+2]-P[i+2],vx=P[k]-P[i],vy=P[k+1]-P[i+1],vz=P[k+2]-P[i+2];
    const d=(uy*vz-uz*vy)*(N[i]+N[k])+(uz*vx-ux*vz)*(N[i+1]+N[k+1])+(ux*vy-uy*vx)*(N[i+2]+N[k+2]); if(d>=0)this.I.push(a,b,c);else this.I.push(a,c,b); if(this.solid)this.vox.push(this.I.length-3) }
  quad(a,b,c,d){ this.tri(a,b,c); this.tri(a,c,d) }
  at(m,fn){ const o=this.M; this.M=o?o.clone().multiply(m):m; fn(); this.M=o }
  // sweep a section along a path. sec: {pts:[[a,b]..], smooth}. a = sideways, b = up.
  sweep(path,sec,o={}){ const m=MI[o.mat||'wood'], up=o.up||[0,1,0], n=path.length, seed=this.r(), tone=o.tone??(this.r()-.5)*(o.jit??1), L=sec.pts.length, rows=[]; let u=0;
    const fr=[]; for(let i=0;i<n;i++){ const T=nrm(sub(path[Math.min(n-1,i+1)],path[Math.max(0,i-1)])); let S=nrm(X(T,up)); fr.push([T,S,X(S,T)]) }
    for(let i=0;i<n;i++){ if(i)u+=Math.hypot(...sub(path[i],path[i-1])); const[T,S,V]=fr[i],k=o.taper?o.taper(i/(n-1)):1,row=[]; let w=0;
      for(let j=0;j<L;j++){ const a=sec.pts[j],b=sec.pts[(j+1)%L],pa=add(add(path[i],S,a[0]*k),V,a[1]*k),pb=add(add(path[i],S,b[0]*k),V,b[1]*k),len=Math.hypot(b[0]-a[0],b[1]-a[1]);
        let na,nb; if(sec.smooth){ na=nrm(add(add([0,0,0],S,a[0]),V,a[1])); nb=nrm(add(add([0,0,0],S,b[0]),V,b[1])) } else { const e=[b[1]-a[1],-(b[0]-a[0])],s=(e[0]*(a[0]+b[0])+e[1]*(a[1]+b[1]))<0?-1:1; na=nb=nrm(add(add([0,0,0],S,e[0]*s),V,e[1]*s)) }
        row.push(this.v(pa,na,u,w,seed,m,tone),this.v(pb,nb,u,w+len,seed,m,tone)); w+=len }
      rows.push(row) }
    for(let i=1;i<n;i++)for(let j=0;j<L;j++){ const A=rows[i-1],B=rows[i]; this.quad(A[j*2],A[j*2+1],B[j*2+1],B[j*2]) }
    if(o.cap!==false)for(const e of [0,n-1]){ if(o.cap===1&&e===0)continue; const[T,S,V]=fr[e],N=e?T:[-T[0],-T[1],-T[2]],k=o.taper?o.taper(e?1:0):1,mm=o.capMat?MI[o.capMat]:m,q=sec.pts.map(a=>this.v(add(add(path[e],S,a[0]*k),V,a[1]*k),N,a[0],a[1],seed,mm,tone)); for(let j=2;j<L;j++)this.tri(q[0],q[j-1],q[j]) } }
  // beam between points with rectangular section (w sideways, h up)
  beam(a,b,w,h,o={}){ this.sweep(o.path||[a,b],rect(w,h,o.bev??Math.min(w,h)*.14),o) }
  pole(a,b,r,o={}){ this.sweep(o.path||[a,b],round(r,o.seg||7),{...o,up:o.up||(Math.abs(b[1]-a[1])>Math.hypot(b[0]-a[0],b[2]-a[2])?[0,0,1]:[0,1,0])}) }
  post(x,z,y0,y1,w,o={}){ const l=o.lean||[(this.r()-.5)*.02,(this.r()-.5)*.02]; this.sweep(o.path||[[x,y0,z],[x+l[0],y1,z+l[1]]],o.round?round(w/2,o.seg||9):rect(w,o.d||w,o.bev??w*.13),{up:[0,0,1],...o}) }
  box(x,y,z,sx,sy,sz,o={}){ const t=o.tilt||0; this.sweep([[x-sx/2,y-t,z],[x+sx/2,y+t,z]],rect(sz,sy,o.bev??Math.min(sx,sy,sz)*.12),o) }
  // surface of revolution; prof = [[r,y]...] bottom to top
  lathe(x,y,z,prof,seg,o={}){ const m=MI[o.mat||'stone'],seed=this.r(),tone=o.tone??0,rows=[],sq=o.square||0; for(let i=0;i<prof.length;i++){ const a=prof[Math.max(0,i-1)],b=prof[Math.min(prof.length-1,i+1)],nr=b[1]-a[1],ny=-(b[0]-a[0]),row=[]; for(let j=0;j<=seg;j++){ const t=(j+(o.off||0))/seg*Math.PI*2,c=Math.cos(t),s=Math.sin(t),k=(sq?1/Math.max(Math.abs(c),Math.abs(s))**sq:1)*(o.warp?o.warp(t,i):1); row.push(this.v([x+prof[i][0]*c*k,y+prof[i][1],z+prof[i][0]*s*k],nrm([c*nr,ny,s*nr]),t*Math.max(.1,prof[i][0]),o.v01?i/(prof.length-1):prof[i][1],seed,o.matAt?MI[o.matAt(i,j)]:m,tone)) } rows.push(row) }
    for(let i=1;i<rows.length;i++)for(let j=0;j<seg;j++)this.quad(rows[i-1][j],rows[i-1][j+1],rows[i][j+1],rows[i][j]) }
  // grid of points g[i][j] with smooth normals; out = approximate outward test point
  grid(g,o={}){ const R=g.length,C=g[0].length,m=o.mat||(()=>MI.thatch),cl=o.closed,ids=[],nn=[]; const f=o.flip?-1:1;
    for(let i=0;i<R;i++){ ids.push([]);nn.push([]); for(let j=0;j<C;j++){ const l=g[i][j?j-1:cl?C-2:0],r=g[i][j<C-1?j+1:cl?1:C-1],d=g[i?i-1:0][j],u=g[i<R-1?i+1:R-1][j]; let n=nrm(X(sub(r,l),sub(u,d))); n=[n[0]*f,n[1]*f,n[2]*f]; if(o.out&&n[0]*o.out[0]+n[1]*o.out[1]+n[2]*o.out[2]<0)n=[-n[0],-n[1],-n[2]]; nn[i].push(n); const w=o.uv?o.uv(i,j):[0,0]; ids[i].push(this.v(g[i][j],n,w[0],w[1],o.seed||0,m(i,j),o.tone?o.tone(i,j):0)) } }
    for(let i=1;i<R;i++)for(let j=1;j<C;j++){ this.quad(ids[i-1][j-1],ids[i-1][j],ids[i][j],ids[i][j-1]) } return nn }
  // straw strokes scattered on a grid: narrow tapered blades that follow the slope (rows of g run bottom to top)
  strokes(g,nn,count,o={}){ const s0=this.n,keep=this.solid; this.solid=false; const R=g.length-1,C=g[0].length-1,cum=[];let A=0; const a0=o.r0||0,a1=o.r1??R; for(let i=a0;i<a1;i++)for(let j=0;j<C;j++){A+=Math.hypot(...X(sub(g[i][j+1],g[i][j]),sub(g[i+1][j],g[i][j])));cum.push(A)} const r=this.r,m=MI[o.mat||'thatch'];
    for(let k=0;k<count;k++){ const t=r()*A;let lo=0,hi=cum.length-1;while(lo<hi){const q=(lo+hi)>>1;cum[q]<t?lo=q+1:hi=q} const i=a0+(lo/C|0),j=lo%C,fu=r(),fv=r(); const p=[0,1,2].map(c=>lerp(lerp(g[i][j][c],g[i][j+1][c],fu),lerp(g[i+1][j][c],g[i+1][j+1][c],fu),fv)),n=nn[i][j];
      const band=o.band?o.band(p,(i+fv)/R):1; if(r()>band)continue; const dn=nrm(sub(g[i][j],g[i+1][j])),sd=X(dn,n),ln=Math.min(r.range(...(o.len||[.22,.55])),o.eave===undefined?9:.07+Math.max(0,p[1]-o.eave)*1.6),w=r.range(...(o.wid||[.011,.030]))*(LOW?1.45:1),dr=(r()-.5)*.22,li=r.range(...(o.lift||[.012,.05])),tone=(o.tone||0)+(r()-.5)*(o.tj??2),seed=r();
      const q=add(p,n,.012),e=add(add(add(q,dn,ln),sd,dr*ln),n,li),N=nrm(add(add(n,sd,(r()-.5)*.7),dn,-.12-(r()*.25))),b0=add(q,sd,-w),b1=add(q,sd,w);
      const A0=this.v(b0,N,p[1],k*.37,seed,m,tone),A1=this.v(b1,N,p[1],k*.37+w,seed,m,tone),E1=this.v(add(e,sd,w*.35),N,p[1]+ln,k*.37+w,seed,m,tone),E0=this.v(add(e,sd,-w*.35),N,p[1]+ln,k*.37,seed,m,tone); this.quad(A0,A1,E1,E0) } this.solid=keep; this.q4.push([s0,this.n]) }
  blade(p,d,len,w,o={}){ const keep=this.solid;this.solid=false;const m=MI[o.mat||'green'],s=nrm(X(d,[.3,.2,.9])),tip=add(add(p,d,len),[0,-(o.droop??.3)*len,0]),mid=add(add(p,d,len*.55),[0,-(o.droop??.3)*len*.18,0]),n=nrm([d[0]*.3-.2,.8,d[2]*.3+.5]),t=o.tone??(this.r()-.5)*2; const a=this.v(add(p,s,-w),n,0,0,.3,m,t-.8),b=this.v(add(p,s,w),n,0,w,.3,m,t-.8),c=this.v(add(mid,s,w*.8),n,len,w,.3,m,t),e=this.v(add(mid,s,-w*.8),n,len,0,.3,m,t),f=this.v(tip,n,len,0,.3,m,t+.6); this.quad(a,b,c,e);this.tri(e,c,f); // both faces
    const k=[-n[0],n[1],-n[2]],A=this.v(add(p,s,-w),k,0,0,.3,m,t-.8),B=this.v(add(p,s,w),k,0,w,.3,m,t-.8),F=this.v(tip,k,len,0,.3,m,t+.3); this.I.push(A,F,B); this.solid=keep }

  // --- bake occlusion on a voxel grid, then lamp glow; return the finished group
  finish(o){ const n=this.n,P=this.P.slice(0,this.n*3),N=this.N.slice(0,this.n*3),G=this.G.slice(0,this.n*4),T=this.T.slice(0,this.n*3),I=n>65535?new Uint32Array(this.I):new Uint16Array(this.I), all={n,P,N,G,T,I,vox:Uint32Array.from(this.vox),q4:this.q4,fix:this.fix,lights:this.lights}, how={cell:o.cell,ground:o.ground,reach:o.reach,floorAO:o.floorAO,ao:o.ao}, aG=new THREE.BufferAttribute(G,4), aT=new THREE.BufferAttribute(T,3);
    // the soft shadows in its corners come from the helper a moment later (everyone who shows a building waits for settled() first), or are worked out here
    if(!later('shadeIn',[all,how],v=>{ if(v){aG.array.set(v.G);aT.array.set(v.T)}else shadeIn(all,how); aG.needsUpdate=aT.needsUpdate=true }))shadeIn(all,how);
    const g=new THREE.BufferGeometry(),B=(a,s,c,nz)=>new THREE.BufferAttribute(a,s,nz); g.setAttribute('position',B(P,3)); const n8=new Int8Array(n*4);for(let i=0;i<n;i++)for(let c=0;c<3;c++)n8[i*4+c]=Math.round(N[i*3+c]*127); const ib=new THREE.InterleavedBuffer(n8,4);g.setAttribute('normal',new THREE.InterleavedBufferAttribute(ib,3,0,true));
    g.setAttribute('aG',aG); g.setAttribute('aT',aT); g.setIndex(new THREE.BufferAttribute(I,1)); g.computeBoundingSphere();
    const mat=material(); mat.uniforms.uWater.value=o.water?1:0; mat.uniforms.uAge.value=o.age??.3; mat.uniforms.uGlow.value=o.glow?1:0; const mesh=new THREE.Mesh(g,mat); mesh.onBeforeRender=sunMap(g,mat,o.map||1024); mesh.name=o.name; const grp=new THREE.Group(); grp.name=o.name; grp.add(mesh); grp.userData.shadow=o.shadow||[]; grp.userData.triangles=I.length/3; return grp }
}
// one-time sun shadow: depth of this building seen from the sun, in the building's own space (redone only if it is turned)
let depthMat; function sunMap(geo,mat,size){ let key=''; const inv=new THREE.Matrix3(),dir=new THREE.Vector3(),cam=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);
  return function(r){ const e=this.matrixWorld.elements,k=[e[0],e[2],e[8],e[10],e[4],e[6]].map(v=>v.toFixed(2)).join(); if(k===key)return; key=k;
    inv.setFromMatrix4(this.matrixWorld).invert(); dir.copy(mat.userData.sun||SUN).applyMatrix3(inv).normalize(); const s=geo.boundingSphere,R=s.radius*1.02; cam.left=cam.bottom=-R;cam.right=cam.top=R;cam.near=.1;cam.far=R*3;cam.position.copy(s.center).addScaledVector(dir,R*1.5);cam.up.set(0,1,0);cam.lookAt(s.center);cam.updateProjectionMatrix();cam.updateMatrixWorld();
    depthMat=depthMat||new THREE.ShaderMaterial({side:THREE.DoubleSide,vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'void main(){gl_FragColor=vec4(1.);}'});
    let rt=mat.userData.rt; if(!rt){ rt=mat.userData.rt=new THREE.WebGLRenderTarget(size,size,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthTexture:new THREE.DepthTexture(size,size,THREE.UnsignedIntType)}) }
    const sc=new THREE.Scene(),me=new THREE.Mesh(geo,depthMat);me.frustumCulled=false;sc.add(me); const cast=mat.userData.caster; if(cast){cast.frustumCulled=false;sc.add(cast)} const old=r.getRenderTarget(),f=r.getActiveCubeFace(),ml=r.getActiveMipmapLevel(),ac=r.autoClear; r.autoClear=true;r.setRenderTarget(rt);r.render(sc,cam);r.setRenderTarget(old,f,ml);r.autoClear=ac;
    const u=mat.uniforms;u.uSh.value=rt.depthTexture;u.uShM.value.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);u.uTexel.value=1/size;u.uShOn.value=1; mat.uniformsNeedUpdate=true } }
let LOW=false; const rect=(w,h,b)=>{if(LOW&&Math.min(w,h)<.13)b=0;w/=2;h/=2;return{pts:b?[[-w+b,h],[w-b,h],[w,h-b],[w,-h+b],[w-b,-h],[-w+b,-h],[-w,-h+b],[-w,h-b]]:[[-w,h],[w,h],[w,-h],[-w,-h]]}};
const round=(r,s)=>(s=LOW?Math.min(s,r>.08?7:5):s,{smooth:true,pts:Array.from({length:s},(_,i)=>{const a=i/s*Math.PI*2;return[Math.cos(a)*r,Math.sin(a)*r]})});
const mat4=(x,y,z,ry=0,rx=0,rz=0)=>new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx,ry,rz,'YXZ')).setPosition(x,y,z);

// ---------- bridge ----------
const HALF=6.5, arch=x=>{const t=clamp(Math.abs(x)/HALF,0,1.06);return .45+1.85*lerp(1-t*t,Math.cos(t*Math.PI/2),.45)};
function giboshi(g,x,y,z,k,seg){ // onion finial in aged copper with a sleeve
  g.lathe(x,y,z,[[.128,-.16],[.134,-.15],[.134,-.02],[.15,0],[.15,.035],[.10,.055],[.085,.085],[.115,.11],[.15,.16],[.158,.21],[.14,.27],[.095,.325],[.045,.365],[.022,.40],[.004,.435]].map(p=>[p[0]*k,p[1]*k]),seg,{mat:'copper',tone:(g.r()-.5)}) }
export function bridge(q=1){ LOW=q<.7; const g=new Geo(71),r=g.r,hi=q>.7,NS=hi?44:24,W=1.13;
  const curve=(off,z,x0=-HALF,x1=HALF,n=NS)=>Array.from({length:n+1},(_,i)=>{const x=lerp(x0,x1,i/n),s=(arch(x+.02)-arch(x-.02))/.04,l=Math.hypot(1,s);return[x-s/l*off,arch(x)+off/l,z]});
  const rail=(off,z,x1)=>Array.from({length:NS+1},(_,i)=>{const x=lerp(-x1,x1,i/NS);return[x,arch(x)+off,z]});
  for(const s of [-1,1]){
    g.beam(0,0,.15,.34,{path:curve(-.27,s*W),mat:'verm',bev:.03,tone:-.55});           // curved side beam
    g.beam(0,0,.20,.055,{path:curve(-.075,s*(W+.005)),mat:'verm',bev:.015,tone:.7}); // cap strip that catches the sun
    g.beam(0,0,.17,.05,{path:curve(-.455,s*W),mat:'verm',bev:.012,tone:-.5});        // lower lip
    g.beam(0,0,.11,.12,{path:curve(.075,s*(W-.03)),mat:'verm',bev:.022,tone:.2});    // curb rail
    g.beam(0,0,.075,.075,{path:rail(.57,s*(W-.03),6.42),mat:'verm',bev:.018,tone:.1});   // middle rail
    g.sweep(rail(.99,s*(W-.03),6.42),{pts:[[-.075,-.03],[-.075,.025],[-.045,.06],[0,.072],[.045,.06],[.075,.025],[.075,-.03],[.045,-.055],[-.045,-.055]]},{mat:'verm',tone:.5}); // hand-rounded top rail
    const px=[-6.42,-3.28,0,3.24,6.42]; for(const[i,x0]of px.entries()){ const end=i===0||i===4,x=x0+(r()-.5)*.03,y=arch(x),w=end?.235:.175,top=y+(end?1.24:1.15); g.post(x,s*(W-.03),y-(end?.62:.36),top,w,{round:1,seg:hi?12:8,mat:'verm',tone:.1}); giboshi(g,x,top+.13*(end?1.06:.8),s*(W-.03),end?1.06:.8,hi?14:9);
      if(!end)g.box(x,y+.97,s*(W-.03),w*1.5,.15,.2,{mat:'verm',tone:-.2}) }
    const nu=20; for(let i=1;i<nu;i++){ const x=lerp(px[0],px[4],i/nu)+(r()-.5)*.03; if(px.some(p=>Math.abs(p-x)<.22))continue; const y=arch(x); g.post(x,s*(W-.03),y+.1,y+(i%2?.95:.57),.052,{mat:'verm',d:.06,bev:.01,jit:1.4}) }
  }
  g.beam(0,0,.18,.26,{path:curve(-.24,0,-HALF,HALF,16),mat:'verm',bev:0,tone:-.3});
  // deck: planks laid one by one along the arc
  let s=0; const len=[];for(let x=-HALF-.12;x<HALF+.12;x+=.01){len.push([s,x]);s+=Math.hypot(.01,arch(x+.01)-arch(x))} const xAt=v=>{let i=Math.min(len.length-1,Math.max(0,v/s*len.length|0));while(i>0&&len[i][0]>v)i--;while(i<len.length-1&&len[i+1][0]<v)i++;return len[i][1]};
  for(let a=0;a<s-.1;){ const w=r.range(.19,.285),x=xAt(a+w/2),sl=Math.atan((arch(x+.02)-arch(x-.02))/.04),L=1.27+r.range(-.03,.035),o=r.range(-.02,.02); g.at(mat4(x,arch(x)-.005+r.range(-.006,.008),o,r.range(-.012,.012),0,sl),()=>{const c=r.range(-.008,.008);g.beam(0,0,w-.022,.07,{path:[[0,0,-L],[0,c,-.45],[0,c+r.range(-.006,.006),.4],[0,0,L]],mat:'deck',bev:.012,jit:2.2})}); a+=w }
  // cross joists: cream-painted ends poke out under the beams
  for(let i=0;i<14;i++){ const x=lerp(-5.9,5.9,i/13)+(r()-.5)*.05,y=arch(x)-.155; g.beam([x,y,-W-.17],[x,y,W+.17],.085,.095,{mat:'verm',capMat:'cut',bev:.01,tone:-.2}) }
  // trestles standing in the water
  for(const x of [-2.55,2.6]){ const y=arch(x)-.50,sx=Math.sign(x)*.16; g.beam([x,y-.1,-1.62],[x+.01,y-.1,1.62],.2,.22,{mat:'verm',capMat:'cut',bev:.03});
    for(const z of [-1,1]){ const top=[x,y-.18,z*1.05],bot=[x+sx,-1.4,z*1.36]; g.pole(top,bot,.105,{path:[top,add(top,sub(bot,top),.33),add(top,sub(bot,top),.66),bot],seg:hi?11:7,mat:'verm',up:[0,0,1],taper:t=>.94+.12*t}); g.box(x,y-.24,z*1.06,.27,.07,.27,{mat:'verm',tone:.4}) }
    for(const h of [.42,.83]){ const yy=lerp(y,0,h),k=lerp(1.05,1.36,(y-yy)/(y+1.4))+.28,xx=x+sx*(y-yy)/(y+1.4); g.beam([xx,yy,-k],[xx,yy+.015,k],.075,.15,{mat:'verm',capMat:'cut',bev:.012,tone:-.1}); for(const z of [-1,1])g.box(xx,yy+.09,z*(k-.24),.14,.045,.09,{mat:'deck',bev:.008}) }
    g.beam([x+sx*.3,y-.32,-.98],[x+sx*.62,.28,1.18],.06,.09,{mat:'verm',tone:-.4}); g.beam([x+sx*.3,y-.32,.98],[x+sx*.62,.28,-1.18],.06,.09,{mat:'verm',tone:-.4}) }
  // landing stones
  for(const s of [-1,1]){ g.box(s*6.66,.34,0,.42,.24,2.75,{mat:'stone',bev:.06}); for(const z of [-1.02,1.05])g.lathe(s*6.45,-.1,z,[[.34,0],[.36,.18],[.3,.34],[.18,.4],[0,.41]],hi?10:7,{mat:'stone',warp:t=>1+.12*Math.sin(t*3+z*9)}) }
  const sh=[];for(let i=-4;i<=4;i++)sh.push({x:i*1.45,y:arch(i*1.45)-.1,z:0,r:1.25,density:.8});
  return g.finish({name:'bridge',cell:.105,reach:6,ground:-9,ao:.95,water:1,map:hi?1536:1024,shadow:sh}) }

// ---------- thatched roof ----------
function thatchRoof(g,o,q){ const {ex,ez,gx,ye,yr,hipT,seed}=o,rz=o.rz??.17,rc=o.rc??.75,kc=o.con??.28,th=o.thick??.46,sag=o.sag??.13,r=g.r,D=Math.sqrt(q);
  const ease=u=>(1-u)*(1-kc)+kc*(1-u)*(1-u), dz=t=>rz+(ez-rz)*ease(t), wx=t=>t>=hipT?gx:gx+(ex-gx)*ease(t/hipT);
  const warp=(x,y,z,t)=>{ const e=x/ex; return[x,y-sag*(1-e*e)*(.35+.65*t)+(fbm(x*.8+seed,z*.8+seed)-.5)*.2*(1-.5*t)+.10*Math.pow(Math.abs(e),3)*(1-t),z+(noise(x*1.1+seed,t*4)-.5)*.09*Math.sign(z)] };
  const nf=Math.round(o.nf*D)*2,nc=q>.7?6:4,ns=Math.round((o.ns||9)*D)*2;
  const ring=(w,d,R,y,t)=>{ const a=[],P=(x,z)=>a.push(warp(x,y,z,t)); R=Math.max(.02,Math.min(R,w*.9,d*.9)); const arc=(cx,cz,a0)=>{for(let i=1;i<nc;i++){const f=a0-i/nc*Math.PI/2;P(cx+Math.cos(f)*R,cz+Math.sin(f)*R)}};
    for(let i=0;i<=nf;i++)P(lerp(-(w-R),w-R,i/nf),d); arc(w-R,d-R,Math.PI/2); for(let i=0;i<=ns;i++)P(w,lerp(d-R,-(d-R),i/ns)); arc(w-R,-(d-R),0); for(let i=0;i<=nf;i++)P(lerp(w-R,-(w-R),i/nf),-d); arc(-(w-R),-(d-R),-Math.PI/2); for(let i=0;i<=ns;i++)P(-w,lerp(-(d-R),d-R,i/ns)); arc(-(w-R),d-R,Math.PI); a.push(a[0]); return a };
  // rows from the underside, round the cut eaves edge, up the slope
  const lip=[[-1.15,-th+.34],[-.75,-th+.14],[-.40,-th-.02],[-.22,-th],[-.10,-th*.72],[-.02,-th*.40],[.03,-th*.16],[.02,-.03]], rows=[],T=[]; const LR=lip.length;
  for(const[a,b]of lip){rows.push(ring(ex+a,ez+a,rc+a*.5,ye+b,0));T.push(0)}
  const nt=Math.max(3,Math.round(hipT*22*D)); for(let i=1;i<=nt;i++){const t=hipT*i/nt;rows.push(ring(wx(t),dz(t),rc*(1-i/nt)*.9+.02,ye+(yr-ye)*t,t));T.push(t)}
  const uv=(G)=>(i,j)=>{const p=G[i][j];return[p[1]*1.25,Math.abs(j<=nf?p[0]:p[2]+20)+(p[2]<0?40:0)]};
  const mats=i=>i<3?MI.dark:i<LR-1?MI.straw:MI.thatch, strat=i=>i<LR?[0,0,-.6,-.9,.5,-.3,.7,.2][i]:0;
  const n1=g.grid(rows,{closed:true,mat:mats,uv:uv(rows),tone:strat,seed:.2});
  const nu=Math.max(4,Math.round((1-hipT)*20*D)),up=[[],[]]; for(let i=0;i<=nu;i++){const t=lerp(hipT,1,i/nu),R=.02*(1-0);for(const s of[1,-1]){const a=[];for(let j=0;j<=nf;j++)a.push(warp(lerp(-gx,gx,j/nf)*s,ye+(yr-ye)*t,dz(t)*s,t));up[s>0?0:1].push(a)}}
  const nA=g.grid(up[0],{uv:uv(up[0]),seed:.2}),nB=g.grid(up[1],{uv:(i,j)=>[up[1][i][j][1]*1.25,Math.abs(up[1][i][j][0])+40],seed:.2});
  // verge: thatch thickness at the gable, soffit, and the gable wall set back inside
  const vt=o.verge??.34,gw=o.recess??.42,yh=ye+(yr-ye)*hipT; for(const sx of[-1,1]){ const inner=[]; for(const s of[1,-1]){ const A=[],B=[],Cc=[]; for(let i=0;i<=nu;i++){const t=lerp(hipT,1,i/nu),j=(s>0)===(sx>0)?nf:0,p=up[s>0?0:1][i][j],sl=(dz(Math.max(0,t-.01))-dz(Math.min(1,t+.01)))/(.02*(yr-ye)),l=Math.hypot(1,sl); const qz=Math.max(0,Math.abs(p[2])-vt/l)*s,qy=p[1]-vt*sl/l*.8-(Math.abs(p[2])<vt?.12:0); A.push(p);B.push([p[0]+sx*.03,qy,qz]);Cc.push([p[0]-sx*gw,qy,qz])} inner.push(Cc);
      g.grid([A,A.map((p,i)=>[p[0]+sx*.05,lerp(p[1],B[i][1],.35),lerp(p[2],B[i][2],.35)]),A.map((p,i)=>[p[0]+sx*.045,lerp(p[1],B[i][1],.7),lerp(p[2],B[i][2],.7)]),B],{out:[sx,0,0],mat:()=>MI.straw,tone:i=>[.6,-.4,.5,-.8][i],uv:(i,j)=>[i*.12,j*.3]}); g.grid([B,Cc],{out:[0,-1,-s],mat:()=>MI.dark}) }
    const gxw=sx*(gx-gw+.03),N=[sx,0,0],m=MI[o.gableMat||'wood']; const[a,b]=inner,ya=yh-.2; g.quad(g.v([gxw-sx*.03,ya,-dz(hipT)],N,0,0,.4,MI.dark,0),g.v([gxw-sx*.03,ya,dz(hipT)],N,0,2,.4,MI.dark,0),g.v([gxw-sx*.03,yr-.2,.05],N,2,2,.4,MI.dark,0),g.v([gxw-sx*.03,yr-.2,-.05],N,2,0,.4,MI.dark,0));
    const hz=dz(hipT)-.1,H=a[nu][1]-ya; o.gable&&g.at(mat4(gxw,ya,0,sx*Math.PI/2),()=>o.gable(hz,H,z=>{let y=ya;for(let i=0;i<=nu;i++)if(Math.abs(a[i][2])>=Math.abs(z))y=a[i][1];return y-ya}));
    // small thatch ledge under the gable
    const e=[];for(let i=0;i<=4;i++)e.push(warp(sx*gx,yh,lerp(-dz(hipT),dz(hipT),i/4),hipT)); g.grid([e,e.map(p=>[p[0]-sx*(gw+.05),p[1]+.03,p[2]])],{out:[0,1,0],mat:()=>MI.thatch,uv:(i,j)=>[i*.4,j]}) }
  // brush-stroke straw, gathered in soft uneven courses
  const cs=o.courses||6,band=(p,t)=>{const h=(p[1]-ye)/(yr-ye)*cs+(fbm(p[0]*.7+seed,p[2]*.7)-.5)*1.5,f=h-Math.floor(h);return .16+.84*Math.pow(1-Math.abs(f-.3)/.7,2.2)*smooth(.28,.62,fbm(p[0]*.55+9+seed,h*1.7+p[2]*.4))*1.5};
  const S=o.straw*(q>.7?q:q*.62); g.strokes(rows,n1,S*.62,{r0:LR-1,band,eave:ye}); g.strokes(up[0],nA,S*.62*(1-hipT)*1.1,{band}); g.strokes(up[1],nB,S*.3*(1-hipT),{band});
  g.strokes(rows,n1,S*.26,{r0:4,r1:LR,len:[.08,.2],wid:[.010,.024],lift:[.0,.05],mat:'straw',tone:.4}); g.strokes(rows,n1,S*.16,{r0:LR-2,r1:LR+1,len:[.14,.3],lift:[.01,.05],tone:.3,eave:ye-.05});
  // ridge: bundled cap, long poles and crossed timbers
  const rl=gx+.06,ry=x=>warp(x,yr,0,1)[1],line=(dy,z,n=10,e=rl)=>Array.from({length:n+1},(_,i)=>{const x=lerp(-e,e,i/n);return[x,ry(x)+dy+(r()-.5)*.012,z]});
  g.sweep(line(.0,0,12),{smooth:true,pts:[[-.40,-.26],[-.34,-.02],[-.2,.12],[0,.17],[.2,.12],[.34,-.02],[.40,-.26]].map(p=>[p[0]*(o.cap||1),p[1]])},{mat:o.capMat||'straw',tone:-.6});
  const cap=o.cap||1; for(const s of[-1,1]){ g.pole(0,0,.045,{path:line(.10,s*.27*cap),seg:6,mat:'wood',tone:.5}); g.pole(0,0,.04,{path:line(-.10,s*.42*cap,10,rl+.05),seg:6,mat:'wood',tone:.1}) } g.pole(0,0,.055,{path:line(.235,0,10,rl+.12),seg:7,mat:'wood',tone:.6});
  const nx=o.cross||6; for(let i=0;i<nx;i++){ const x=lerp(-rl+.22,rl-.22,i/(nx-1))+(r()-.5)*.1,y=ry(x),k=r.range(.92,1.1)*(o.xk||1); for(const s of[-1,1]){ const f=(r()-.5)*.08; g.beam([x+s*.05,y-.30*k,s*.60*k*cap],[x+s*.05+f,y+.50*k,-s*.23*k],.085,.10,{mat:'wood',capMat:'cut',up:[1,0,0],jit:1.6,taper:t=>1-.18*t}) } }
  // ridge grasses
  for(let i=0,c=(o.tufts??26)*q;i<c;i++){ const x=r.range(-rl,rl);if(noise(x*1.6+seed,3)<.45)continue; const p=[x,ry(x)+.12,r.range(-.2,.25)]; for(let k=0;k<4;k++)g.blade(p,nrm([r.range(-.5,.5),1,r.range(-.5,.5)]),r.range(.14,.34),.012,{mat:'green',droop:.25}) }
  return {dz,ry} }

// ---------- walls, windows, small things ----------
const backing=(g,x0,x1,y0,y1,z=-.05,mat='dark')=>{const v=(x,y)=>g.v([x,y,z],[0,0,1],y,x,.5,MI[mat],0);g.quad(v(x0,y0),v(x1,y0),v(x1,y1),v(x0,y1))};
function boards(g,x0,x1,y0,y1,o={}){ const r=g.r; if(!o.top)backing(g,x0,x1,y0,y1,-.03); for(let x=x0;x<x1-.03;){ let w=r.range(.15,.25);if(x1-x-w<.09)w=x1-x; const c=x+w/2,z=r.range(-.004,.012),yt=o.top?Math.max(y0+.02,o.top(c)):y1; g.sweep([[c,y0+(o.rag?r.range(0,.05):0),z],[c+r.range(-.006,.006),(y0+yt)/2,z],[c,yt,z]],rect(w-.016,.03,.006),{up:[0,0,1],jit:2,...o,cap:false}); x+=w } }
function plaster(g,x0,x1,y0,y1,z=0,mat='plaster'){ const nx=Math.max(2,Math.round((x1-x0)/.22)),ny=Math.max(2,Math.round((y1-y0)/.2)),G=[];for(let i=0;i<=ny;i++){G.push([]);for(let j=0;j<=nx;j++)G[i].push([lerp(x0,x1,j/nx),lerp(y0,y1,i/ny),z+(noise(j*.9+x0*7,i*.9)-.5)*.012])} g.grid(G,{mat:()=>MI[mat],uv:(i,j)=>G[i][j],seed:g.r()}) }
function shoji(g,x0,x1,y0,y1,o={}){ const z=o.z||0,nx=o.nx||3,ny=o.ny||5,f=.045,kick=o.kick||0,m=o.mat||'wood',yb=y0+kick; // paper, frame, thin lattice
  const nyP=5,nxP=4,G=[];for(let i=0;i<=nyP;i++){G.push([]);for(let j=0;j<=nxP;j++)G[i].push([lerp(x0,x1,j/nxP),lerp(yb,y1,i/nyP),z])} g.grid(G,{mat:()=>MI.paper,uv:(i,j)=>[lerp(x0,x1,j/nxP),i/nyP],seed:g.r()});
  if(kick)boards(g,x0,x1,y0,yb,{mat:m});
  g.post(x0+f/2,z+.02,y0,y1,f,{d:.05,mat:m,bev:.006});g.post(x1-f/2,z+.02,y0,y1,f,{d:.05,mat:m,bev:.006}); for(const y of[yb+f/2,y1-f/2])g.box((x0+x1)/2,y,z+.02,x1-x0,f*1.1,.05,{mat:m,bev:.006,cap:false});
  for(let i=1;i<nx;i++)g.sweep([[lerp(x0,x1,i/nx),yb,z+.014],[lerp(x0,x1,i/nx),y1,z+.014]],rect(.015,.02,0),{up:[0,0,1],mat:m,cap:false}); for(let i=1;i<ny;i++)g.sweep([[x0,lerp(yb,y1,i/ny),z+.012],[x1,lerp(yb,y1,i/ny),z+.012]],rect(.018,.015,0),{mat:m,cap:false});
  const e=g.M?new THREE.Vector3((x0+x1)/2,(yb+y1)/2,z).applyMatrix4(g.M):{x:(x0+x1)/2,y:(yb+y1)/2,z}; g.lights.push([e.x,e.y,e.z,.45,.95]) }
function lantern(g,x,y,z,k=1,q=1){ const p=[];const n=9;for(let i=0;i<=n*2;i++){const t=i/(n*2),R=Math.sin(Math.acos(clamp(1-2*t,-1,1)*.86))*.175*(i%2?1:.965);p.push([R*k,(t*.46-.23)*k])}
  g.pole([x,y+.24*k,z],[x,y+.5*k,z],.008,{seg:4,mat:'dark'}); g.lathe(x,y,z,p,q>.7?14:9,{mat:'paper',v01:1}); for(const s of[-1,1])g.lathe(x,y+s*.245*k,z,[[.10*k,-.025*k],[.105*k,.025*k],[0,.026*k]],10,{mat:'dark'}); g.pole([x,y-.27*k,z],[x+.01,y-.42*k,z],.014,{seg:5,mat:'verm'}); g.lights.push([x,y,z,.95,1.05]) }
// curved clay-tile pent roof, local: x along, slopes from (y1,z=0) down to (y0,z=d)
function tiles(g,x0,x1,yTop,yBot,d,q){ const r=g.r,n=Math.round((x1-x0)/(q>.7?.25:.36)),w=(x1-x0)/n,cN=4,sl=(yBot-yTop)/d,l=Math.hypot(1,sl),sec=[[0,0],[.18,.0],[.30,.055],[.42,.075],[.54,.055],[.66,0],[1,-.012]];
  for(let i=0;i<n;i++)for(let c=0;c<cN;c++){ const a=c/cN,b=(c+1)/cN+.03,tone=(r()-.5)*1.8,x=x0+i*w,o=r.range(-.004,.006),P=(t,k,li)=>{const f=sec[k],y=lerp(yTop,yBot,t)-Math.sin(t*Math.PI)*.035+f[1]*w/.25+li+o-.05*smooth(.0,.35,Math.min(1,Math.abs((x-x0)/(x1-x0)-.5)*.0));return[x+f[0]*w,y,t*d]};
    const R0=sec.map((_,k)=>P(a,k,0)),R1=sec.map((_,k)=>P(b,k,.022)); g.grid([R1,R0],{mat:()=>MI.tile,tone:()=>tone,uv:(q,k)=>[x+k*.04+i,c+q*.3],seed:r()});
    g.grid([R1.map(p=>[p[0],p[1]-.035,p[2]-.004]),R1],{mat:()=>MI.tile,tone:()=>tone-.9,uv:(q,k)=>[k*.1,q]}); if(c===cN-1){ const p=P(b,3,.012);g.lathe(0,0,0,[[0,0]],3); g.at(mat4(p[0],p[1]-.05,p[2]+.004,0,Math.PI/2),()=>g.lathe(0,0,0,[[.055,-.05],[.058,.008],[.04,.018],[0,.02]],8,{mat:'tile',tone:.8})) } } }
// split-shingle pent roof weighted with river stones
function shingles(g,x0,x1,yTop,yBot,d,q){ const r=g.r,cN=Math.max(4,Math.round(d/.27)),sl=(yBot-yTop)/d,an=Math.atan(-sl); for(let c=0;c<cN;c++){ const t=(c+.5)/cN,z=t*d,y=lerp(yTop,yBot,t); for(let x=x0-r()*.1;x<x1-.02;){ const w=Math.min(r.range(.11,.24),x1-x+.03),L=d/cN*1.32;g.at(mat4(x+w/2,y+.03+r.range(0,.012),z+r.range(-.015,.03),r.range(-.03,.03),an-.055),()=>g.beam([0,0,-L/2],[0,0,L/2],w-.012,.022,{mat:'deck',bev:0,jit:2.6,tone:(r()-.5)*2-.7}));x+=w } }
  for(const t of[.3,.72]){ const y=lerp(yTop,yBot,t)+.085,z=t*d;g.pole([x0,y,z],[x1,y+.01,z],.035,{seg:6,tone:.3}); for(let x=x0+.3;x<x1-.1;x+=r.range(.45,1.5)){const k=r.range(.08,.15);g.lathe(x,y-.02,z-.1,[[k*.8,0],[k,.05],[k*.75,.12],[0,.15]],7,{mat:'stone',warp:a=>1+.18*Math.sin(a*2+x*5)})} } }
function pot(g,x,z,k,leaf,q){ const r=g.r; g.lathe(x,0,z,[[.13,0],[.19,.1],[.21,.24],[.17,.34],[.19,.37],[.17,.38],[.14,.33],[0,.32]].map(p=>[p[0]*k,p[1]*k]),q>.7?12:8,{mat:leaf==='water'?'tile':'clay',tone:r()-.5}); if(leaf==='water')return; for(let i=0;i<26*q;i++){const a=r()*6.28,e=r.range(.2,.9);g.blade([x+Math.cos(a)*.05,.34*k,z+Math.sin(a)*.05],nrm([Math.cos(a)*e,1,Math.sin(a)*e]),r.range(.2,.48)*k,.022,{mat:i%5?'green':leaf,droop:.35})} }
function firewood(g,w,h,d,q){ // stack in local space: x along, cut ends facing +z
  const r=g.r,R=.075;let row=0;for(let y=R;y<h;y+=R*1.72,row++){for(let x=(row%2?R:0)+R;x<w-R;x+=R*2.02){if(row>h/R/1.72-2&&noise(x*2.3,4)<.42)continue;const k=R*r.range(.84,1.06),z=r.range(-.03,.04);g.pole([x,y,z],[x+r.range(-.01,.01),y,z+d],k,{seg:q>.7?8:6,mat:'wood',capMat:'cut',jit:2.4,up:[Math.sin(row+x),Math.cos(row+x),0]})}} }
const room=(g,x0,x1,y0,y1,d)=>{ const i0=g.n; backing(g,x0,x1,y0,y1,-d,'straw'); const q=(a,b,c,e,n,m)=>g.quad(...[a,b,c,e].map(p=>g.v(p,n,p[1],p[0]+p[2],.3,MI[m],-.4))); q([x0,y0,0],[x1,y0,0],[x1,y0,-d],[x0,y0,-d],[0,1,0],'deck'); for(const[x,n]of[[x0,1],[x1,-1]])q([x,y0,0],[x,y1,0],[x,y1,-d],[x,y0,-d],[n,0,0],'wood'); g.fix.push([i0,g.n]) };
const face=(g,ry,x,y,z,fn)=>g.at(mat4(x,y,z,ry),fn);

// ---------- cottages ----------
export function cottage(variant=0,q=1){ return variant===2?shed(q):variant===1?farm(q):main(q) }
function frame(g,xs,y0,y1,rails,w=.14){ for(const x of xs)g.post(x,.03,y0,y1,w,{jit:1.4,tone:-.1+(g.r()-.5)*.8}); for(const[y,h]of rails)g.beam([xs[0]-.06,y,.045],[xs[xs.length-1]+.06,y+.01,.045],.1,h,{tone:.1}) }
function main(q){ LOW=q<.7; const g=new Geo(301),r=g.r,hx=3.05,zf=1.85,zb=-2.2,F=.52,H=2.82;
  // footing stones and floor frame
  for(const x of[-3,-1.6,-.05,1.6,3])for(const z of[zf,zb,3.0])g.lathe(x,-.05,z,[[.2,0],[.22,.1],[.16,.18],[0,.19]],8,{mat:'stone',warp:t=>1+.13*Math.sin(t*2+x*4)});
  backing(g,-hx,hx,.0,F,zf-.35); for(const s of[-1,1])face(g,s*Math.PI/2,s*(hx-.06),0,(zf+zb)/2,()=>backing(g,-2.02,2.02,0,F,0));
  // front wall: board bay, four sliding shoji, plaster bay with a lattice window
  face(g,0,0,0,zf,()=>{ const D=2.28; frame(g,[-hx,-1.72,1.72,hx],.1,H+.2,[[F-.06,.17],[D,.13],[H,.16]]);
    boards(g,-hx+.07,-1.79,F,1.28);shoji(g,-2.86,-1.95,1.34,D-.08,{nx:4,ny:3});plaster(g,-hx+.07,-1.79,1.28,D-.06,-.02);
    room(g,-1.65,1.65,F-.02,D,1.1); g.lights.push([-.2,1.3,zf-.3,.8,.8]); // warm room behind the open screen
    const w=.825; for(const[x,z]of[[-1.65,0],[-.825+.02,-.05],[.5,-.05],[.825,0]])shoji(g,x,x+w,F+.03,D-.06,{z,nx:4,ny:6,kick:.34});
    for(const x of[-1.65,0,1.65])g.box(x,D+.32,0,.05,.42,.05); plaster(g,-hx+.07,hx-.07,D+.06,H-.06,-.02);
    boards(g,1.79,hx-.07,F,1.12);plaster(g,1.79,hx-.07,1.12,D-.06,-.02);shoji(g,2.0,2.8,1.28,2.02,{nx:3,ny:3}); g.box(2.4,1.24,.05,.98,.06,.1); });
  for(const s of[-1,1])face(g,s*Math.PI/2,s*hx,0,(zf+zb)/2,()=>{ const L=(zf-zb)/2,D=2.05; frame(g,[-L,-.65,.72,L],.1,H+.2,[[F-.06,.16],[1.22,.09],[D,.11],[H,.15]]);
    boards(g,-L+.07,L-.07,F,1.2);boards(g,-L+.07,-.72,1.26,D,{});plaster(g,.79,L-.07,1.26,D,-.02);shoji(g,-.58,.65,1.28,D-.05,{nx:6,ny:4}); plaster(g,-L+.07,L-.07,D+.05,H-.06,-.02);
    for(const x of[-.35,0,.4])g.post(x,.07,1.24,D,.035,{d:.03,bev:0}) });
  face(g,Math.PI,0,0,zb,()=>{ frame(g,[-hx,-1.1,.9,hx],.1,H+.2,[[F-.06,.16],[1.9,.11],[H,.15]]);boards(g,-hx+.07,hx-.07,F,1.85,{});plaster(g,-hx+.07,hx-.07,1.95,H-.06,-.02);shoji(g,-.6,.4,1.0,1.75,{nx:4,ny:3,z:.03}) });
  // engawa porch
  const pz=2.98; for(let z=zf+.1,i=0;z<pz+.02;i++){const w=r.range(.16,.23);g.beam(0,0,w-.012,.055,{path:[[-hx-.08+r.range(-.03,.03),F,z+w/2],[-.6,F-.012,z+w/2],[1.1,F-.008,z+w/2],[hx+.08+r.range(-.03,.03),F,z+w/2]],mat:'deck',bev:.01,jit:2});z+=w}
  g.beam([-hx-.05,F-.1,pz],[hx+.05,F-.1,pz],.09,.14,{}); for(const x of[-hx+.02,-1.62,1.62,hx-.02]){ g.post(x,pz,.08,2.42,.13,{tone:.1}); g.beam([x,2.36,zf],[x,2.30,pz+.1],.08,.11,{}); }
  g.beam([-hx-.32,2.40,pz],[hx+.32,2.39,pz],.13,.15,{tone:.2,capMat:'cut'});
  // steps, sandals, a cat-sized cushion of light on the porch
  g.box(-.1,.13,3.52,1.35,.26,.5,{mat:'stone',bev:.05}); g.box(-.08,.36,3.24,1.15,.07,.32,{mat:'deck',tone:.4});for(const x of[-.55,.4])g.box(x,.29,3.24,.08,.12,.26,{}); for(const x of[-.27,-.14]){g.box(x,.425,3.24,.075,.022,.2,{mat:'cut',bev:.006});g.beam([x-.03,.445,3.22],[x+.03,.445,3.20],.016,.016,{mat:'verm',bev:0})}
  // tiled veranda eave and rafters
  g.at(mat4(0,0,zf),()=>{ for(let x=-3.5;x<=3.55;x+=.36)g.beam([x,2.76,.0],[x+.01,2.44,1.50],.055,.07,{capMat:'cut',bev:0}); const y=(x,z)=>[x,lerp(2.82,2.49,z/1.5),z]; g.quad(g.v(y(-3.66,0),[0,-1,0],0,0,.2,MI.wood,-.5),g.v(y(3.66,0),[0,-1,0],0,7,.2,MI.wood,-.5),g.v(y(3.66,1.5),[0,-1,0],1.5,7,.2,MI.wood,-.5),g.v(y(-3.66,1.5),[0,-1,0],1.5,0,.2,MI.wood,-.5));
    tiles(g,-3.68,3.68,2.87,2.53,1.56,q); for(const s of[-1,1])g.beam([s*3.7,2.89,0],[s*3.7,2.52,1.58],.06,.13,{tone:.3}) });
  thatchRoof(g,{ex:3.95,ez:3.12,gx:2.35,ye:3.30,yr:5.62,hipT:.60,seed:3,nf:24,ns:9,thick:.52,rc:.95,straw:11300,cross:6,courses:6,recess:.26,verge:.27,
    gable:(hz,H,top)=>{ boards(g,-hz+.1,hz-.1,.05,H,{top:x=>top(x)+.03,tone:.7}); {let e=hz;while(e>.1&&top(e)<.5)e-=.03;g.beam([-e,.42,.05],[e,.42,.05],.07,.07,{tone:.9})} for(let i=-3;i<=3;i++)g.post(i*.11,.05,.45,Math.max(.5,Math.min(.92,top(i*.11)-.06)),.03,{d:.03,bev:0,tone:1}) }},q);
  lantern(g,-2.02,1.92,2.80,1.05,q);lantern(g,2.04,1.90,2.80,1.05,q);
  // little stories: firewood by the right wall, pots, a broom
  face(g,Math.PI/2,hx+.10,.06,1.55,()=>{firewood(g,2.3,.95,.34,q)}); for(const z of[1.62,-.82])g.post(hx+.28,z,0,1.2,.06,{round:1,seg:6});
  pot(g,-3.0,3.5,1.05,'pink',q);pot(g,-2.5,3.62,.72,'green',q);pot(g,2.75,3.45,1.2,'water',q);
  g.pole([2.62,.05,3.14],[2.80,1.45,3.06],.016,{seg:5,mat:'cut'}); for(let i=0;i<22*q;i++)g.blade([2.66,.42,3.12],nrm([r.range(-.25,.35),-1,r.range(-.2,.3)]),.4,.012,{mat:'cut',droop:0});
  return g.finish({name:'cottage-main',cell:.15,reach:7,map:q>.7?1536:1024,shadow:[{x:0,y:3.6,z:0,r:3.1,density:1},{x:-2,y:2.7,z:.2,r:2.1,density:.9},{x:2,y:2.7,z:.2,r:2.1,density:.9},{x:-1.6,y:1.2,z:0,r:1.9,density:1},{x:1.6,y:1.2,z:0,r:1.9,density:1},{x:0,y:4.9,z:0,r:1.4,density:.9}]}) }
function farm(q){ LOW=q<.7; const g=new Geo(517),r=g.r,hx=2.35,zf=1.6,zb=-1.6,F=.34,H=2.35; // steeper roof, open gables, lean-to kitchen wing forming an L
  for(const x of[-2.3,-.7,.8,2.3])g.lathe(x,-.05,zf,[[.18,0],[.2,.1],[.13,.17],[0,.18]],7,{mat:'stone'});
  face(g,0,0,0,zf,()=>{ const D=1.98; frame(g,[-hx,-.8,.62,hx],.06,H+.2,[[F-.05,.14],[D,.12],[H,.13]]); boards(g,-hx+.07,-.87,F,D-.05);shoji(g,-2.0,-1.1,1.0,1.75,{nx:4,ny:3,z:.03}); g.box(-1.55,.96,.06,1.1,.06,.11,{tone:.4});
    room(g,-.73,.55,F-.02,D,1); shoji(g,-.10,.55,F+.02,D-.05,{nx:3,ny:6,kick:.4,z:-.03}); for(let i=0;i<4;i++){const x=-.7+i*.31;g.grid([[[x,1.32+.02*(i%2),.1],[x+.15,1.30,.125],[x+.295,1.32,.1]],[[x,1.62,.09],[x+.15,1.62,.10],[x+.295,1.62,.09]],[[x,1.93,.08],[x+.15,1.93,.08],[x+.295,1.93,.08]]],{mat:()=>MI.indigo,uv:(a,b)=>[a,b*.2],tone:()=>i%2*.6})} g.pole([-.8,1.93,.09],[.62,1.93,.09],.018,{seg:5});
    boards(g,.69,hx-.07,F,1.1);plaster(g,.69,hx-.07,1.1,D-.05,-.02);shoji(g,1.05,1.95,1.18,1.8,{nx:4,ny:3}); plaster(g,-hx+.07,hx-.07,D+.05,H-.05,-.02) });
  for(const s of[-1,1])face(g,s*Math.PI/2,s*hx,0,0,()=>{frame(g,[-1.6,0,1.6],.06,H+.2,[[F-.05,.14],[1.35,.09],[H,.13]]);boards(g,-1.53,1.53,F,1.3);plaster(g,-1.53,1.53,1.38,H-.05,-.02)});
  face(g,Math.PI,0,0,zb,()=>{frame(g,[-hx,0,hx],.06,H+.2,[[F-.05,.14],[H,.13]]);boards(g,-hx+.07,hx-.07,F,H-.05)});
  g.box(-.1,.09,2.12,1.1,.2,.5,{mat:'stone',bev:.05});
  // narrow shingle hood over the front
  g.at(mat4(0,0,zf),()=>{shingles(g,-hx-.35,hx+.2,2.42,2.12,.92,q);for(let x=-2.5;x<2.5;x+=.55)g.beam([x,2.38,0],[x,2.10,.88],.05,.06,{capMat:'cut',bev:0});g.beam([-hx-.3,2.09,.72],[hx+.15,2.08,.72],.08,.09,{capMat:'cut'})}); for(const x of[-hx-.1,hx])g.beam([x,1.62,zf+.05],[x,2.05,zf+.72],.06,.07,{});
  thatchRoof(g,{ex:2.95,ez:2.45,gx:2.72,ye:2.92,yr:5.35,hipT:.10,seed:11,nf:18,ns:7,thick:.44,rc:.42,con:.16,straw:6900,cross:5,courses:6,sag:.17,recess:.45,verge:.36,tufts:16,
    gable:(hz,H,top)=>{ boards(g,-hz+.06,hz-.06,.02,H,{top:x=>top(x)+.03}); for(const[y,h]of[[.74,.11],[1.5,.08]]){let e=hz;while(e>.1&&top(e)<y+.1)e-=.03;g.beam([-e,y,.05],[e,y,.05],.07,h,{tone:.6})} shoji(g,-.34,.34,.86,1.42,{nx:3,ny:3,z:.03}) }},q);
  // wing: lean-to kitchen coming forward on the right, shingled roof with stones
  g.at(mat4(hx+.98,0,.55),()=>{ const w=.98,zf=1.9,zb=-1.9,Hh=1.95; face(g,0,0,0,zf,()=>{ g.post(-w,.03,.05,Hh+.22,.14);g.post(w,.03,.05,1.70,.14);g.beam([-w-.06,.24,.045],[w+.06,.25,.045],.1,.12,{});g.beam([-w,Hh-.10,.045],[w,1.66,.045],.09,.1,{tone:.2});backing(g,-w,w,.1,1.62,-.04);boards(g,-w+.06,w-.06,.28,1,{top:x=>lerp(Hh-.13,1.64,(x+w)/(2*w))});shoji(g,-.45,.45,.95,1.55,{nx:4,ny:3,z:.03})});
    face(g,Math.PI/2,w,0,0,()=>{frame(g,[-1.9,-.4,1.9],.05,1.72,[[.24,.12],[1.6,.1]]);boards(g,-1.84,1.84,.28,1.56)}); face(g,Math.PI,0,0,zb,()=>boards(g,-w,w,.1,Hh)); face(g,-Math.PI/2,-w,0,1.4,()=>{boards(g,-.5,.46,.28,Hh+.22);g.beam([-.5,.24,.045],[.46,.25,.045],.1,.12,{})});
    g.at(new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(-w-.02,0,0),()=>{ shingles(g,-2.25,2.25,2.52,1.72,2.3,q); for(let x=-2.1;x<2.2;x+=.6)g.beam([x,2.46,.02],[x,1.68,2.22],.055,.07,{capMat:'cut',bev:0}) }) });
  face(g,Math.PI/2,hx+2.02,.04,1.55,()=>firewood(g,1.7,.7,.3,q)); pot(g,-2.1,2.35,.9,'pink',q);pot(g,.95,2.3,.75,'green',q); lantern(g,.95,1.6,2.2,.85,q);
  return g.finish({name:'cottage-farm',cell:.15,reach:7,map:1024,shadow:[{x:0,y:3.2,z:0,r:2.5,density:1},{x:-1.4,y:2,z:0,r:1.9,density:1},{x:1.4,y:2,z:0,r:1.9,density:1},{x:0,y:4.4,z:0,r:1.5,density:.9},{x:3.4,y:1.2,z:.9,r:1.35,density:.9},{x:3.4,y:1.2,z:-.6,r:1.3,density:.9}]}) }
function shed(q){ LOW=q<.7; const g=new Geo(733),r=g.r,hx=1.25,z1=.95,H=1.72; // open-fronted wood shed under a small shaggy roof
  for(const x of[-hx,hx])for(const z of[-z1,z1]){g.lathe(x,-.04,z,[[.15,0],[.17,.08],[.1,.14],[0,.15]],7,{mat:'stone'});g.post(x,z,.08,H+.25,.13,{round:1,seg:7})}
  for(const z of[-z1,z1])g.beam([-hx-.25,H,z],[hx+.25,H+.02,z],.1,.13,{capMat:'cut'}); face(g,Math.PI,0,0,-z1,()=>boards(g,-hx,hx,.12,H)); face(g,0,0,0,-z1+.06,()=>boards(g,-hx,hx,.12,H)); for(const s of[-1,1]){face(g,s*Math.PI/2,s*hx,0,0,()=>{boards(g,-z1+.05,z1-.05,.12,1.3,{rag:1});g.beam([-z1,1.33,.02],[z1,1.33,.02],.05,.08,{})});face(g,-s*Math.PI/2,s*(hx-.04),0,0,()=>boards(g,-z1+.05,z1-.05,.12,1.3))}
  face(g,0,-1.1,.05,-.25,()=>firewood(g,1.45,1.1,.8,q)); pot(g,.8,.55,.95,'water',q); g.pole([1.02,.05,.9],[1.12,1.65,1.0],.018,{seg:5,mat:'cut'}); g.box(1.0,.12,.92,.2,.26,.03,{mat:'tile'});
  thatchRoof(g,{ex:1.85,ez:1.62,gx:1.62,ye:2.12,yr:3.32,hipT:.22,seed:23,nf:12,ns:6,thick:.34,rc:.4,con:.2,straw:3000,cross:4,courses:4,sag:.1,recess:.28,verge:.24,cap:.72,xk:.72,tufts:14,gable:(hz,H,top)=>boards(g,-hz+.04,hz-.04,.02,H,{top:x=>top(x)+.02})},q);
  return g.finish({name:'shed',cell:.11,reach:7,map:q>.7?1024:512,shadow:[{x:0,y:2.3,z:0,r:1.6,density:1},{x:0,y:1,z:-.2,r:1.2,density:.8}]}) }

// ---------- stone lantern ----------
export function stoneLantern(q=1){ LOW=q<.7; const g=new Geo(91),s=q>.7?6:6,n=q>.7?24:12,hex=6; const wob=k=>(t,i)=>1+.02*Math.sin(t*3+i*1.7+k);
  const hexw=(t,i)=>{const a=((t/(Math.PI/3))%1+1)%1-.5;return Math.cos(Math.PI/6)/Math.cos(a*Math.PI/3)*(1+.012*Math.sin(t*2+i))};
  g.lathe(0,-.06,0,[[.40,0],[.41,.12],[.36,.17],[.29,.19],[.24,.23],[.16,.27]],n,{warp:hexw}); g.lathe(0,.2,0,[[.125,0],[.12,.2],[.128,.235],[.145,.25],[.145,.29],[.125,.31],[.112,.5],[.13,.55]],n,{warp:wob(1)});
  g.lathe(0,.74,0,[[.14,0],[.24,.06],[.30,.10],[.31,.17],[.27,.18],[.0,.185]],n,{warp:hexw});
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2+Math.PI/6;g.post(Math.cos(a)*.185,Math.sin(a)*.185,.91,1.17,.06,{mat:'stone',bev:.01})} g.lathe(0,.92,0,[[.13,0],[.13,.25]],12,{mat:'paper',v01:1}); g.lights.push([0,1.04,.1,.8,.35],[0,1.04,-.1,.6,.35]);
  const roofW=(t,i)=>{const a=((t/(Math.PI/3))%1+1)%1-.5,h=Math.cos(Math.PI/6)/Math.cos(a*Math.PI/3),e=[1,1,1,.8,.4,0][i]??0;return h*(1+.10*Math.pow(Math.abs(a)*2,4)*e)};
  g.lathe(0,1.15,0,[[.2,.02],[.41,.0],[.435,.055],[.36,.10],[.22,.17],[.12,.24],[.10,.255]],n,{warp:roofW}); g.lathe(0,1.40,0,[[.07,0],[.12,.02],[.12,.045],[.07,.055],[.095,.10],[.085,.15],[.04,.2],[0,.235]],n>>1,{warp:wob(2)});
  for(let i=0;i<34*q;i++){const a=g.r()*6.28;g.blade([Math.cos(a)*.4,-.02,Math.sin(a)*.4],nrm([Math.cos(a)*.5,1,Math.sin(a)*.5]),g.r.range(.1,.26),.012,{})}
  return g.finish({name:'stone-lantern',cell:.055,reach:5,map:512,shadow:[{x:0,y:1.25,z:0,r:.4,density:.9},{x:0,y:.6,z:0,r:.26,density:.8},{x:0,y:.15,z:0,r:.38,density:.8}]}) }

// ---------- pagoda ----------
export function pagoda(q=1){ LOW=q<.7; const g=new Geo(415),n=q>.7?8:4,K0=1.28; g.sc=true; g.M=new THREE.Matrix4().makeScale(K0,K0,K0); let y=.5; g.box(0,.22,0,4.6,.5,4.6,{mat:'stone',bev:.06});
  for(let f=0;f<5;f++){ const w=1.55-f*.17,e=w+1.08-f*.07,h=f?1.12:1.55,y1=y+h; // body
    for(let s=0;s<4;s++)face(g,s*Math.PI/2,0,y,0,()=>{ plaster(g,-w,w,.1,h,w-.04); for(const x of[-w,-w*.36,w*.36,w])g.post(x,w,0,h,.13,{mat:'verm'}); for(const t of[.12,h*.62,h-.1])g.beam([-w-.1,t,w+.01],[w+.1,t,w+.01],.1,.12,{mat:'verm',bev:0}); backing(g,-w*.32,w*.32,.16,h*.6,w+.0,'dark'); g.beam([-w-.25,h*.28,w+.34],[w+.25,h*.28,w+.34],.06,.06,{mat:'verm',bev:0}); g.beam([-w-.3,.0,w+.2],[w+.3,.0,w+.2],.36,.09,{mat:'verm',bev:0}); g.beam([-w-.2,h+.02,w+.16],[w+.2,h+.02,w+.16],.3,.16,{mat:'verm',bev:0});
      // roof slope with upturned corners
      const G=[],K=4,rise=f===4?1.15:.62,ins=f===4?.12:w-.12; for(let i=0;i<=K;i++){const t=i/K,ww=lerp(e,ins,t);G.push([]);for(let j=0;j<=n;j++){const u=j/n*2-1;G[i].push([u*ww,h+.06+rise*(t*.55+t*t*.45)+.30*Math.pow(Math.abs(u),3.2)*(1-t)*(1-t),ww])}} g.grid(G,{mat:()=>MI.tile,uv:(i,j)=>[i*.3,j*.3],tone:(i,j)=>i===0?.8:(j%2)*.35-.2}); g.grid([G[0].map(p=>[p[0]*.72,h+.12,w+.05]),G[0].map(p=>[p[0]*.985,p[1]-.13,p[2]-.05]),G[0]],{mat:i=>i?MI.verm:MI.wood,uv:(i,j)=>[i,j*.3]});
      if(q>.7)for(let j=0;j<=8;j++){const u=j/4-1,b=G.map((r,i)=>{const t=i/K,ww=lerp(e,ins,t);return[u*ww,h+.10+rise*(t*.55+t*t*.45)+.30*Math.pow(Math.abs(u),3.2)*(1-t)*(1-t),ww]});g.sweep(b,rect(.08,.08,0),{mat:'tile',tone:.4,cap:false,up:[0,.6,.8]})} });
    y=y1+.42 } y+=.75; g.box(0,y-.05,0,.5,.3,.5,{mat:'copper'}); g.pole([0,y,0],[0,y+3.1,0],.05,{mat:'copper',seg:6}); for(let i=0;i<9;i++)g.lathe(0,y+.45+i*.2,0,[[.05,-.03],[.24-i*.013,0],[.05,.03]],10,{mat:'copper'}); g.lathe(0,y+2.5,0,[[0,-.16],[.14,-.05],[.16,.05],[.07,.2],[0,.5]],8,{mat:'copper'});
  const sh=[];for(let i=0;i<5;i++)sh.push({x:0,y:2+i*2.2,z:0,r:2.7-i*.28,density:.95}); return g.finish({name:'pagoda',glow:1,cell:.38,reach:5,map:1024,shadow:sh}) }

// ---------- torii ----------
export function torii(q=1){ LOW=q<.7; const g=new Geo(627),n=q>.7?14:8,seg=q>.7?12:8,hx=1.12,ln=(L,y,c)=>Array.from({length:n+1},(_,i)=>{const u=i/n*2-1;return[u*L,y+c*Math.pow(Math.abs(u),2.4),0]});
  for(const s of[-1,1]){ g.pole([s*(hx+.10),0,0],[s*hx,2.72,0],.115,{path:[[s*(hx+.1),-.1,0],[s*(hx+.06),.9,.006],[s*(hx+.03),1.8,-.005],[s*hx,2.74,0]],seg,mat:'verm',taper:t=>1.08-.16*t}); g.lathe(s*(hx+.1),-.1,0,[[.21,0],[.2,.22],[.165,.28],[.12,.285]],seg,{mat:'stone'}); g.lathe(s*(hx+.095),.18,0,[[.133,0],[.133,.2],[.12,.21]],seg,{mat:'dark'}); g.box(s*hx,2.70,0,.34,.07,.34,{mat:'verm'}) }
  g.sweep(ln(1.80,2.82,.10),rect(.2,.17,.025),{mat:'verm',tone:.2}); g.sweep(ln(2.02,2.985,.15),rect(.29,.15,.03),{mat:'verm',tone:.5,capMat:'dark'}); g.sweep(ln(2.08,3.085,.16),{pts:[[-.21,-.03],[-.2,.02],[0,.085],[.2,.02],[.21,-.03]]},{mat:'wood',tone:-.6});
  g.beam([-1.52,2.26,0],[1.52,2.27,0],.12,.19,{mat:'verm',bev:.02}); g.box(0,2.53,.02,.3,.38,.09,{mat:'wood',tone:.4}); for(const s of[-1,1])for(const k of[-.17,.17])g.box(s*(hx+.02)+k,2.38,0,.09,.06,.15,{mat:'wood'});
  // straw rope with paper streamers
  const rope=Array.from({length:13},(_,i)=>{const u=i/6-1;return[u*1.02,2.12-.20*(1-u*u),.1]}); g.pole(0,[0,0,0],.032,{path:rope,seg:6,mat:'straw',up:[0,0,1],taper:t=>.7+1.1*Math.sin(t*Math.PI)}); for(const i of[2,5,7,10]){const p=rope[i];for(let k=0;k<3;k++)g.box(p[0]+(k%2?.035:-.01),p[1]-.09-k*.085,.105,.075,.09,.006,{mat:'plaster',bev:0,tilt:.012})}
  return g.finish({name:'torii',age:.62,cell:.09,reach:5,map:512,shadow:[{x:-1.15,y:1.3,z:0,r:.2,density:.7},{x:1.15,y:1.3,z:0,r:.2,density:.7},{x:-.9,y:2.95,z:0,r:.42,density:.8},{x:0,y:2.95,z:0,r:.42,density:.8},{x:.9,y:2.95,z:0,r:.42,density:.8}]}) }

export function demo(q=1){ const G=new THREE.Group(),put=(o,x,z,ry=0)=>{o.position.set(x,0,z);o.rotation.y=ry;G.add(o)}; put(bridge(q),0,3); put(cottage(0,q),-6.5,-8,.22); put(cottage(1,q),3,-9,-.18); put(cottage(2,q),10,-7,-.4); put(stoneLantern(q),-7.6,2.2); put(torii(q),9.5,0,-.3); put(pagoda(q),9,-26); return G }

export { Geo, MI, mat4, round, rect, tiles, shoji, boards, plaster, lantern, face, shingles, backing, frame, pot, firewood };
