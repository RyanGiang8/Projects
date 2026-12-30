// Loading work done off to the side: unpacking the map, laying the snow, shaping the hills, reading skies and road scans
import {readMap,buildMap} from './map.js';import {initialSnow} from './snowfall.js';import {rings} from './terrain.js';import {half} from './half.js';
let base='';const at=u=>new URL(u,base).href,bufs=o=>{const s=new Set(),f=v=>{if(ArrayBuffer.isView(v))s.add(v.buffer);else if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype)Object.values(v).forEach(f)};f(o);return [...s]};
const px=async(n,S)=>{const b=await createImageBitmap(await(await fetch(at(`assets/tex/${n}.webp`))).blob(),{resizeWidth:S,resizeHeight:S,resizeQuality:'high'}),c=new OffscreenCanvas(S,S).getContext('2d',{willReadFrequently:true});c.drawImage(b,0,0);b.close();return c.getImageData(0,0,S,S).data};
const jobs={
  async land(){const raw=await readMap(at('assets/map/')),map=buildMap(raw),{H,hx,hz,HS}=map,hg=new Uint16Array(H.length),nm=new Uint16Array(hx*hz*2);for(let i=0;i<H.length;i++)hg[i]=half(H[i]);
    for(let k=0;k<hz;k++)for(let i=0;i<hx;i++){const a=k*hx+Math.max(0,i-1),b=k*hx+Math.min(hx-1,i+1),c=Math.max(0,k-1)*hx+i,d=Math.min(hz-1,k+1)*hx+i,o=(k*hx+i)*2;nm[o]=half((H[a]-H[b])/(2*HS));nm[o+1]=half((H[c]-H[d])/(2*HS))}
    return {raw,snow:initialSnow(map),ground:{hg,nm}}},
  hills:(W,D)=>rings(W,D),
  async hard(S){const N=['asphalt_02','clean_asphalt','stone_tile_wall'],col=new Uint8Array(S*S*12),nor=new Uint8Array(S*S*12);
    await Promise.all(N.map(async(n,l)=>{const [d,k,a]=await Promise.all([px(n+'_d',S),px(n+'_n',S),px(n+'_arm',S)]),o=S*S*4*l;for(let i=0;i<S*S*4;i+=4){col[o+i]=d[i];col[o+i+1]=d[i+1];col[o+i+2]=d[i+2];col[o+i+3]=a[i+1];nor[o+i]=k[i];nor[o+i+1]=255-k[i+1];nor[o+i+2]=a[i];nor[o+i+3]=255}}));return {S,col,nor}},
  /** a photographed sky (Radiance file), bottom row first, and where its sun is */
  async sky(n){const b=new Uint8Array(await(await fetch(at(`assets/tex/${n}.hdr`))).arrayBuffer());let p=0;const line=()=>{let s='';while(b[p]!==10)s+=String.fromCharCode(b[p++]);p++;return s};while(line()!=='');const [,h,w]=line().match(/-Y (\d+) \+X (\d+)/).map(Number),data=new Uint16Array(w*h*4),row=new Uint8Array(w*4);let best=-1,bi=0;
    for(let y=0;y<h;y++){if(b[p]!==2||b[p+1]!==2||(b[p+2]<<8|b[p+3])!==w)throw Error('sky format');p+=4;for(let c=0;c<4;c++)for(let x=0;x<w;){let k=b[p++];if(k>128){k-=128;const v=b[p++];while(k--)row[c*w+x++]=v}else while(k--)row[c*w+x++]=b[p++]}
      for(let x=0,o=(h-1-y)*w*4;x<w;x++,o+=4){const e=row[3*w+x]?2**(row[3*w+x]-136):0,r=row[x]*e,g=row[w+x]*e;data[o]=half(r);data[o+1]=half(g);data[o+2]=half(row[2*w+x]*e);data[o+3]=15360;if(y<h/2&&r+g>best){best=r+g;bi=x}}}
    return {data,w,h,at:bi/w}}};
onmessage=async({data:m})=>{base=m.base;try{const out=await jobs[m.what](...m.a);postMessage({id:m.id,out},bufs(out))}catch(e){postMessage({id:m.id,error:e.message})}};
