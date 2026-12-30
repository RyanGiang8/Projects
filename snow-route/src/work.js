// Asks the loading worker for things, so the page stays free while they are made
const w=new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),wait=new Map();let id=0;
w.onmessage=({data:{id,out,error}})=>{const [ok,no]=wait.get(id);wait.delete(id);error?no(Error(error)):ok(out)};w.onerror=e=>{for(const [,no] of wait.values())no(Error(e.message||'The loader could not start'));wait.clear()};
export const work=(what,...a)=>new Promise((ok,no)=>{wait.set(++id,[ok,no]);w.postMessage({id,what,a,base:document.baseURI})});
/** let the page draw and answer clicks */
export const breathe=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=()=>requestAnimationFrame(()=>r());c.port2.postMessage(0)});
let t0=0;/** same, but only once this stretch of work has gone on for a while */
export const maybe=async(ms=10)=>{if(performance.now()-t0>ms){await breathe();t0=performance.now()}};
