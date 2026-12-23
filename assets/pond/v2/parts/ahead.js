/* Work done ahead of time. ahead-worker.js (packed as ahead.min.js) runs on another processor core from the moment the page opens, and does the sums that always come out the same:
   the clouds, the mountains, the leaves, the meadow map. The first script in each page starts it and keeps what it sends in window.__ahead.
   given(name, sum): the answer if it has arrived, otherwise it is worked out here, exactly as before. due(...names): wait for answers on their way. */
const A=globalThis.__ahead||{got:{},want:{},off:1};
export const given=(k,f)=>{ const v=A.got[k]; if(v===undefined)return f(); delete A.got[k]; return v };
/* a helper that has said nothing for four seconds is given up on, once and for all, so nobody waits twice */
let heard=performance.now(), watch=0; for(const w of A.w||[])w.addEventListener('message',()=>{heard=performance.now()});
const quit=()=>{ clearInterval(watch); watch=0; A.off=1; for(const w of A.w||[])w.terminate(); A.w=[]; for(const k in A.want)A.want[k]() };
const wait=()=>{ if(watch)return; heard=performance.now(); let last=heard; watch=setInterval(()=>{ const t=performance.now(); if(t-last>900)heard+=t-last; last=t; if(!Object.keys(A.want).length){clearInterval(watch);watch=0} else if(t-heard>4000)quit() },300) };   // time in which this page itself was too busy to listen does not count
export const due=(...ks)=>Promise.all(ks.map(k=>A.off||k in A.got?0:new Promise(r=>{ A.want[k]=()=>{delete A.want[k];r()}; wait() })));
/* everything has been collected: give the memory back */
export const thanks=()=>{ A.off=1; for(const w of A.w||[])w.terminate(); A.w=[]; A.got={} };
let turn=0; export const ask=(k,job,...a)=>{ if(!A.off)A.w[turn++%A.w.length].postMessage([k,job,a]) };
/* a sum whose answer is only needed a little later: use(answer) runs when it comes back (or with nothing if it never does). False: there is no helper, do it yourself now. settled(): all of them are back */
let n=0; const out=[]; export const later=(job,args,use)=>{ if(A.off)return false; const k='#'+n++; ask(k,job,...args); out.push(due(k).then(()=>{ const v=A.got[k]; delete A.got[k]; use(v) })); return true };
export const settled=()=>Promise.all(out.splice(0));
