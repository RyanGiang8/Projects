// 32-bit number to a 16-bit one for the graphics card
const F=new Float32Array(1),I=new Uint32Array(F.buffer),B=new Uint32Array(512),S=new Uint32Array(512);
for(let i=0;i<256;i++){const e=i-127,o=i|256;if(e<-27){B[i]=0;B[o]=0x8000;S[i]=S[o]=24}else if(e<-14){B[i]=0x400>>(-e-14);B[o]=B[i]|0x8000;S[i]=S[o]=-e-1}else if(e<=15){B[i]=(e+15)<<10;B[o]=B[i]|0x8000;S[i]=S[o]=13}else if(e<128){B[i]=0x7c00;B[o]=0xfc00;S[i]=S[o]=24}else{B[i]=0x7c00;B[o]=0xfc00;S[i]=S[o]=13}}
export const half=v=>{F[0]=v>65504?65504:v<-65504?-65504:v;const f=I[0],e=(f>>23)&0x1ff;return B[e]+((f&0x7fffff)>>S[e])};

/** an even scatter 0..1 for each snow cell, with no visible repeat */
export const speck=i=>{i=Math.imul(i^i>>>13,1540483477);i=Math.imul(i^i>>>15,-1028477379);return ((i^i>>>16)>>>0)/4294967296};
