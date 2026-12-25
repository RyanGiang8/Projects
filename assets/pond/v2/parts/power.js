/* How strong is this computer's graphics chip? A tiny drawing test on a hidden canvas, a few hundredths of a second, done once and remembered.
   probe() gives { soft, k }. soft: there is no graphics chip at work (a locked-down work laptop, a remote desktop), so the 3D scene would crawl: show the picture version.
   k: how many times slower than Ryan's Mac (M2) it is at the two things the scenes ask for, moving points and painting dots. 1 = as fast. */
const KEY='pond-power', SHAPE=1.3, DOTS=2.4;   // milliseconds the Mac needs for each test
export function probe(){ const Q=new URLSearchParams(location.search), f=+Q.get('power'); if(f)return{soft:f>=99,k:f};
  let c=document.createElement('canvas'), g=null; c.width=c.height=1024; try{ g=c.getContext('webgl2',{antialias:false,depth:false,failIfMajorPerformanceCaveat:true,powerPreference:'high-performance'}) }catch(e){} if(!g)return{soft:true,k:99};
  const end=o=>{ g.getExtension('WEBGL_lose_context')?.loseContext(); return o };
  try{ const x=g.getExtension('WEBGL_debug_renderer_info'), name=String(x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)); if(/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name))return end({soft:true,k:99});
    let old=null; try{ old=JSON.parse(localStorage.getItem(KEY)||'null') }catch(e){} if(old&&old.n===name&&old.k>0)return end({soft:false,k:old.k});
    const prog=(v,f)=>{ const p=g.createProgram(); for(const[t,s]of[[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){ const o=g.createShader(t); g.shaderSource(o,'#version 300 es\nprecision highp float;\n'+s); g.compileShader(o); g.attachShader(p,o) } g.linkProgram(p); if(!g.getProgramParameter(p,g.LINK_STATUS))throw 0; return p };
    const shape=prog('void main(){ float a=float(gl_VertexID)*.001; vec3 p=vec3(sin(a),cos(a*1.3),sin(a*.7)); for(int i=0;i<6;i++)p=normalize(p.yzx+vec3(sin(p.x*3.1),cos(p.y*2.3),.4)); gl_Position=vec4(p.xy,.5,1.); }','out vec4 o; void main(){ o=vec4(1.); }');
    const dots=prog('void main(){ gl_Position=vec4(vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.,0.,1.); }','out vec4 o; void main(){ vec2 p=gl_FragCoord.xy*.013; float s=0.; for(int i=0;i<60;i++){ vec2 q=floor(p); s+=fract(sin(dot(q,vec2(127.1,311.7)))*43758.5); p=p*1.31+s*.02; } o=vec4(s*.04); }');
    const px=new Uint8Array(4), wait=()=>g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,px), time=(p,mode,n)=>{ g.useProgram(p); let best=1e9; const t0=performance.now(); for(let i=0;i<9;i++){ const t=performance.now(); g.drawArrays(mode,0,n); wait(); if(i)best=Math.min(best,performance.now()-t); if(performance.now()-t0>200&&i)break } return best };
    g.bindVertexArray(g.createVertexArray()); g.viewport(0,0,1024,1024); const a=time(shape,g.TRIANGLES,1200000), b=time(dots,g.TRIANGLES,3), k=Math.max(.2,(a/SHAPE+b/DOTS)/2); probe.ms=[a,b];
    try{ localStorage.setItem(KEY,JSON.stringify({n:name,k:+k.toFixed(2)})) }catch(e){} return end({soft:false,k}) }catch(e){ return end({soft:false,k:1}) } }
