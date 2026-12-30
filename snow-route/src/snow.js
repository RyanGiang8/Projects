// Snow as a real volume: a 12.5 cm height grid on the CPU, mirrored to one GPU texture (R depth in metres, G how churned or packed it is).
import * as THREE from 'three';import {speck} from './half.js';
import {half} from './half.js';import {initialSnow} from './snowfall.js';
export class Snow{
  constructor(map,pre=initialSnow(map)){this.map=map;const {nx,nz}=map,{d,c,data}=pre;Object.assign(this,{nx,nz,d,c});this.rects=[];this.S=256;
    const T=(d,w,h)=>{const t=new THREE.DataTexture(d,w,h,THREE.RGFormat,THREE.HalfFloatType);t.magFilter=t.minFilter=THREE.LinearFilter;t.generateMipmaps=false;t.needsUpdate=true;return t};
    this.tex=T(data,nx,nz);this.stage=[0,1,2,3].map(()=>T(new Uint16Array(this.S*this.S*2),this.S,this.S));this.si=0}
  at(x,z){const {map}=this,u=(x-map.x0)/map.SS-.5,v=(z-map.z0)/map.SS-.5,i=u|0,k=v|0;if(u<0||v<0||i>=this.nx-1||k>=this.nz-1)return .3;const a=u-i,b=v-k,o=k*this.nx+i,d=this.d;return (d[o]*(1-a)+d[o+1]*a)*(1-b)+(d[o+this.nx]*(1-a)+d[o+this.nx+1]*a)*b}
  mark(i0,k0,i1,k1){i0=Math.max(0,i0);k0=Math.max(0,k0);i1=Math.min(this.nx-1,i1);k1=Math.min(this.nz-1,k1);if(i1<i0||k1<k0)return;
    for(const r of this.rects)if(i0<=r[2]+12&&i1>=r[0]-12&&k0<=r[3]+12&&k1>=r[1]-12){const a=Math.min(r[0],i0),b=Math.min(r[1],k0),c=Math.max(r[2],i1),d=Math.max(r[3],k1);if(c-a<this.S&&d-b<this.S){r[0]=a;r[1]=b;r[2]=c;r[3]=d;return}}
    this.rects.push([i0,k0,i1,k1])}
  /** visit cells inside a rotated rectangle. fn(index, u, v) with u,v in metres in the rectangle's frame */
  rect(cx,cz,yaw,hw,hl,fn){const {map,nx,nz}=this,S=map.SS,c=Math.cos(yaw),s=Math.sin(yaw),ex=Math.abs(c)*hw+Math.abs(s)*hl,ez=Math.abs(s)*hw+Math.abs(c)*hl;
    const i0=Math.max(0,Math.floor((cx-ex-map.x0)/S)),i1=Math.min(nx-1,Math.ceil((cx+ex-map.x0)/S)),k0=Math.max(0,Math.floor((cz-ez-map.z0)/S)),k1=Math.min(nz-1,Math.ceil((cz+ez-map.z0)/S));let n=0;
    for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){const dx=map.x0+(i+.5)*S-cx,dz=map.z0+(k+.5)*S-cz,u=dx*c-dz*s,v=dx*s+dz*c;if(Math.abs(u)<=hw&&Math.abs(v)<=hl){fn(k*nx+i,u,v);n++}}
    if(n)this.mark(i0,k0,i1,k1);return n}
  /** scrape everything above `floor`; returns the volume removed (m3) */
  carve(cx,cz,yaw,hw,hl,floor){let vol=0,wt=0;const {d,c,map}=this,A=map.SS*map.SS;
    this.rect(cx,cz,yaw,hw,hl,i=>{const lawn=map.splat[i*4]+map.splat[i*4+1]+map.splat[i*4+2]<128,h=speck(i),f=floor+(lawn?.05:.002+.007*h*h*h);if(d[i]>f){const q=(d[i]-f)*A;vol+=q;wt+=q*(1+1.7*Math.min(1,c[i]));d[i]=f;c[i]=Math.max(c[i],.75)}});this.weight=vol>0?wt/vol:1;return vol}
  /** drop a soft pile of `vol` m3 centred at x,z */
  pile(x,z,r,vol,churn=1){const {map,nx,nz,d,c}=this,S=map.SS,R=Math.max(1,Math.ceil(r/S)),ci=Math.floor((x-map.x0)/S),ck=Math.floor((z-map.z0)/S);let w=0;const q=[];
    for(let k=-R;k<=R;k++)for(let i=-R;i<=R;i++){const I=ci+i,K=ck+k;if(I<0||K<0||I>=nx||K>=nz)continue;const e=1-(i*i+k*k)/((R+.3)*(R+.3));if(e<=0)continue;const o=K*nx+I,h=.55+.9*(((o*1597334677)>>>0)/4294967296),g=e*e*h;w+=g;q.push(o,g)}
    if(!w)return;const u=vol/(w*S*S);for(let j=0;j<q.length;j+=2){d[q[j]]+=q[j+1]*u;c[q[j]]+=(churn-c[q[j]])*Math.min(1,q[j+1]*u*22)}this.mark(ci-R,ck-R,ci+R,ck+R)}
  /** steep loose snow slides until it rests (about 50 degrees) */
  relax(x,z,r){const {map,nx,nz,d}=this,S=map.SS,m=S*1.15,i0=Math.max(1,((x-r-map.x0)/S)|0),i1=Math.min(nx-2,((x+r-map.x0)/S)|0),k0=Math.max(1,((z-r-map.z0)/S)|0),k1=Math.min(nz-2,((z+r-map.z0)/S)|0);let ch=false;
    for(let k=k0;k<=k1;k++)for(let i=i0;i<=i1;i++){const o=k*nx+i,v=d[o];if(v<.12||this.c[o]<.5)continue;for(const n of [o-1,o+1,o-nx,o+nx]){const e=d[o]-d[n]-m;if(e>.004&&map.splat[n*4+3]<128){const t=e*.24;d[o]-=t;d[n]+=t;this.c[n]=Math.max(this.c[n],.7);ch=true}}}
    if(ch)this.mark(i0,k0,i1,k1);return ch}
  /** a tyre rolls over: pack the snow and leave lug marks. phase is the distance rolled */
  press(x,z,yaw,hw,phase,load=1){const {d,c}=this;let sum=0,n=0;this.rect(x,z,yaw,hw,.2,(i,u,v)=>{const lug=Math.sin((phase+v+Math.abs(u)*.9)*Math.PI*2/.3)>.1?1:0,road=this.map.splat[i*4]>127,to=d[i]>(road?.035:.044)?Math.max(road?.02:.042,Math.min(d[i],.028+d[i]*(.42-.1*load)))+(lug?-.016:.004):d[i];if(to<d[i]&&c[i]<2.2){d[i]=Math.max(road?.004:.042,to);c[i]=2+lug*.1}sum+=d[i];n++});return n?sum/n:0}
  /** send changed areas to the GPU */
  flush(renderer){const {S,nx,d,c}=this;let n=0;while(this.rects.length&&n<4){const [i0,k0,i1,k1]=this.rects.shift();const w=Math.min(S,i1-i0+1),h=Math.min(S,k1-k0+1),t=this.stage[this.si=(this.si+1)%4],a=t.image.data;
      for(let k=0;k<h;k++){let o=(k0+k)*nx+i0,q=k*S*2;for(let i=0;i<w;i++,o++){a[q++]=half(d[o]);a[q++]=half(c[o])}}
      t.needsUpdate=true;renderer.copyTextureToTexture(t,this.tex,new THREE.Box2(new THREE.Vector2(0,0),new THREE.Vector2(w,h)),new THREE.Vector2(i0,k0));n++}}
}
