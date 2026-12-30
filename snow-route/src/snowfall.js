// The snow on the ground at the start of a shift. Runs in the loading worker
import {half} from './half.js';
function noiseTile(n,cells,seed){ // tileable smooth noise 0..1
  let s=seed;const R=()=>(s=(s*16807)%2147483647)/2147483647,g=new Float32Array(cells*cells).map(R),o=new Float32Array(n*n),q=n/cells;
  for(let y=0;y<n;y++){const v=y/q,j=v|0,b=v-j,bb=b*b*(3-2*b),r0=(j%cells)*cells,r1=((j+1)%cells)*cells;for(let x=0;x<n;x++){const u=x/q,i=u|0,a=u-i,aa=a*a*(3-2*a),i0=i%cells,i1=(i+1)%cells;
    o[y*n+x]=(g[r0+i0]*(1-aa)+g[r0+i1]*aa)*(1-bb)+(g[r1+i0]*(1-aa)+g[r1+i1]*aa)*bb}}return o}
export function initialSnow(map){const {nx,nz}=map,d=new Float32Array(nx*nz),c=new Float32Array(nx*nz),N=1024,a=noiseTile(N,8,7),b=noiseTile(N,48,99),e=noiseTile(N,200,1234),f=noiseTile(N,512,4321),{splat,aux}=map;
    for(let k=0,i=0;k<nz;k++){const kr=(k&1023)*N;for(let x=0;x<nx;x++,i++){const q=kr+(x&1023),n1=a[q],n2=b[q],n3=e[q],n4=f[q],R=splat[i*4]/255,G=splat[i*4+1]/255,B=splat[i*4+2]/255;
      const L=Math.max(0,1-R-G-B),dist=aux[i*3+2]/255*8.5,bank=aux[i*3]/255,sh=aux[i*3+1]/255;
      let v=L*(.34+.13*n1+.05*n2)+G*(.255+.05*n1+.015*n2)+B*(.13+.05*n2);
      v*=1-.82*sh;
      // ploughed street: packed snow with bare wheel tracks
      if(R>0){const t=Math.min(Math.abs(dist-1.05),Math.abs(dist-2.75)),bare=Math.max(0,1-t/.55);v+=R*Math.max(0,.012+.03*n2*n3+.012*n4-bare*(.02+.03*n1))*(1+.8*Math.max(0,(dist-3)/1.2))}
      // windrow left by the city plough, across driveway mouths too
      v+=bank*(.42*(.55+.7*n2)+.16*(n3-.4)+.05*(n4-.5))*(1-.35*R);
      d[i]=Math.max(0,v);c[i]=Math.min(1,bank*1.5*(.6+.6*n3)+R*.9)}}
    // settle: soft edges between surfaces, as fallen snow has
    const t=new Float32Array(nx*nz);for(let p=0;p<2;p++){for(let k=0;k<nz;k++)for(let x=2,o=k*nx+2;x<nx-2;x++,o++)t[o]=(d[o-2]+d[o-1]+d[o]+d[o+1]+d[o+2])*.2;for(let k=2;k<nz-2;k++)for(let x=0,o=k*nx;x<nx;x++,o++){const v=(t[o-2*nx]+t[o-nx]+t[o]+t[o+nx]+t[o+2*nx])*.2;const w=map.splat[o*4]/255;d[o]=d[o]*w+v*(1-w)}}
  const data=new Uint16Array(nx*nz*2);for(let i=0;i<nx*nz;i++){data[i*2]=half(d[i]);data[i*2+1]=half(c[i])}return {d,c,data}}
