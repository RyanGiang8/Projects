// Driving model: 6.9 t tractor on four sprung tyres, diesel engine with real torque droop, stepless transmission, tyre grip that depends on what is under it
const G=9.81,clamp=(v,a,b)=>v<a?a:v>b?b:v;
export class Tractor{
  constructor(map,snow){Object.assign(this,{map,snow,x:0,z:0,y:0,yaw:0,pitch:0,roll:0,vx:0,vs:0,vy:0,wy:0,wp:0,wr:0,steer:0,steerIn:0,pedal:0,brake:0,dir:1,park:false,rpm:0,run:false,hand:0,pto:false,ptoN:0,tool:0,m:7700,load:0,slip:0,odo:0,fuel:1,hit:null,shake:0,air:0});
    this.M=7700;this.cg=1.02;this.WB=2.58;this.Iz=11500;
    this.wheels=[{n:'FL',x:.86,z:2.58,R:.62,w:.21,k:2.1e5},{n:'FR',x:-.86,z:2.58,R:.62,w:.21,k:2.1e5},{n:'RL',x:.88,z:0,R:.86,w:.26,k:3.3e5},{n:'RR',x:-.88,z:0,R:.86,w:.26,k:3.3e5}].map(w=>({...w,rot:0,om:0,c:0,h:0,dep:0,mu:.5,N:18000,gy:0}));this.resist=0;this.ptoLoad=0}
  place(x,z,yaw){Object.assign(this,{x,z,yaw,vs:0,vx:0,wy:0,vy:0,wp:0,wr:0,pitch:0,roll:0});this.y=this.map.h(x,z);this.y=Math.max(...this.wheels.map(w=>{const [a,b]=this.pt(w.x,w.z);return this.map.h(a,b)}))-.04}
  pt(lx,lz){const c=Math.cos(this.yaw),s=Math.sin(this.yaw);return [this.x+lx*c+lz*s,this.z-lx*s+lz*c]}
  torque(n){ // Nm, 6.8 L turbo diesel, about 175 hp
    return n<700?430*n/700:n<1500?430+(n-700)/800*390:n<2100?820-(n-1500)/600*200:Math.max(0,620*(1-(n-2100)/220))}
  step(dt){const {map,snow}=this;
    // --- engine: a governor holds the asked-for revs, load pulls them down
    const idle=850,ask=this.run?Math.max(this.flare>0?1060:idle,idle+1250*Math.max(this.hand,this.pto?.92:0,Math.abs(this.vs)>.4||this.pedal>.05?.25+.6*this.pedal:0)):0,n=this.rpm,w=Math.max(n,60)*Math.PI/30;
    const spin=this.pto&&this.run?clamp(n/2000,0,1.1):0;this.ptoN+=(spin-this.ptoN)*Math.min(1,dt*(spin>this.ptoN?1.6:.9));
    const pBlow=this.ptoN*(this.pto?6500+this.ptoLoad:0),pDrive=Math.max(0,this.Fd*this.vs)/.84||0,Tl=(3500+pBlow+pDrive)/w,fuel=this.run?clamp((ask-n)*.011+.12,0,1):0,Te=this.torque(n)*fuel*1.12-(this.run?fuel>0?0:70+n*.03:140);
    this.rpm=clamp(n+(Te-(this.run?Tl:0))/4*dt*30/Math.PI,0,2350);if(this.run&&this.rpm<420){if(!this.starting){this.run=false;this.stalled=true}}else if(this.rpm>700&&this.starting){this.starting=false;this.flare=.7}this.flare=Math.max(0,(this.flare||0)-dt);if(this.starting)this.rpm=Math.min(900,n+dt*(n<240?260:900));this.load=clamp((3500+pBlow+pDrive)/(this.torque(n)*w*1.12+1),0,1.3);this.fuel=Math.max(0,this.fuel-dt*fuel*.00004);
    // --- wheels on the ground
    const cp=this.pitch,cr=this.roll;let Fz=0,Mp=0,Mr=0,fN=0,rN=0,fmu=0,rmu=0,drag=0,gx=0;const fr=[];
    for(const q of this.wheels){const [a,b]=this.pt(q.x,q.z);const d=snow.at(a,b),g=map.h(a,b)+d*.93;q.dep+=(d-q.dep)*Math.min(1,dt*18);q.gy=g;const hub=this.y+q.R-cp*(q.z-this.cg)+cr*q.x;fr.push(g+q.R-hub)}
    const fa=(fr[0]+fr[1])/2;this.wheels.forEach((q,i)=>{const c=i<2?fa:fr[i],cd=clamp((c-q.c)/dt,-3,3);q.c=c;q.N=c>-.02?Math.max(0,q.k*(c+.0)+ (i<2?9e3:1.3e4)*cd):0;q.h=(fr[i]);Fz+=q.N;Mp-=q.N*(q.z-this.cg);Mr+=i<2?0:q.N*q.x;
      const [a,b]=this.pt(q.x,q.z),sf=map.surface(a,b),bare=sf==='road'||sf==='drive'||sf==='walk'?1:.6,t=clamp(q.dep/.03,0,1);q.mu=bare*.74*(1-t)+t*(q.dep>.12?.34:.40);
      if(i<2){fN+=q.N;fmu+=q.mu/2}else{rN+=q.N;rmu+=q.mu/2}drag+=q.N*(.022+Math.min(.13,q.dep*.42))});
    const up=Fz/this.M-G;this.vy=clamp(this.vy+up*dt,-6,4);this.y+=this.vy*dt;this.wp=(this.wp+Mp/14500*dt)*(1-2.2*dt);this.pitch=clamp(this.pitch+this.wp*dt,-.5,.5);this.wr=(this.wr+Mr/6200*dt)*(1-2.4*dt);this.roll=clamp(this.roll+this.wr*dt,-.5,.5);
    // --- steering: about 38 degrees at the wheels, hydraulic so it moves at a fixed rate
    const sp=Math.abs(this.vs),lim=.66/(1+sp*sp*.012);this.steer+=clamp(this.steerIn*lim-this.steer,-dt*.72,dt*.72);
    // --- drive: stepless box asks for a speed, limited by power, grip and engine droop
    // tool: 0 blower carried, 1 on the ground. Only a lowered blower holds the speed back
    const T=clamp(this.tool*1.4-.2,0,1),vmax=this.dir<0?7.2-3.6*T:this.pto?9-4.8*T:12-7.5*T,lug=ask>0?clamp((n-ask*.70)/(ask*.17),0,1):0,vt=this.run&&!this.park?this.pedal*this.pedal**.15*vmax*this.dir*lug:0,Pav=Math.max(0,(this.torque(n)*w*1.12-pBlow-3500)*.84);
    const e=1.2,f=[Math.sin(this.yaw),Math.cos(this.yaw)],l=[Math.cos(this.yaw),-Math.sin(this.yaw)],hx=(map.h(this.x+e,this.z)-map.h(this.x-e,this.z))/(2*e),hz=(map.h(this.x,this.z+e)-map.h(this.x,this.z-e))/(2*e),gl=-(hx*f[0]+hz*f[1])*G*this.M,gs=-(hx*l[0]+hz*l[1])*G*this.M;
    // the box knows what it is pushing against, so only power or grip slows it
    let want=(vt-this.vs)*this.M*(this.pedal>.03?1.9:.9)+(this.pedal>.03&&lug>0?Math.sign(vt)*Math.min(1,sp*3)*(drag+this.resist)-gl:0);const holding=this.pedal<.03&&sp<.12;if(holding||this.park)want=-this.vs*this.M/dt*.35+0;const fmax=this.run?Math.min(46000,Pav/Math.max(sp,.35)):0;let Fd=this.vs*want>=0&&!holding?clamp(want,-fmax,fmax):clamp(want,-38000,38000);if(!this.run&&!this.park)Fd=-Math.sign(this.vs)*Math.min(2500,sp*this.M/dt);
    if(this.brake>.02)Fd=-Math.sign(this.vs)*Math.min(this.brake*52000,sp*this.M/dt);
    // slope pulls on everything
    if(holding||this.park||(this.brake>.5&&sp<.1))Fd=clamp(Fd-gl,-60000,60000);
    const cap=(fN*fmu+rN*rmu),grip=clamp(Fd,-cap*.96,cap*.96);this.slip+=((Math.abs(Fd)>cap*.96?clamp((Math.abs(Fd)-cap*.9)/cap,0,1.2):0)-this.slip)*Math.min(1,dt*8);this.Fd=grip;
    const fx=grip*fN/(fN+rN+1),rx=grip-fx,cs=Math.cos(this.steer),sn=Math.sin(this.steer),a=this.WB-this.cg,b=this.cg;
    // sideways: each axle resists sliding up to what grip is left over
    const vf=this.vx+this.wy*a,vfl=vf*cs-this.vs*sn,vr=this.vx-this.wy*b,fmF=Math.sqrt(Math.max(0,(fN*fmu)**2-fx*fx)),fmR=Math.sqrt(Math.max(0,(rN*rmu)**2-rx*rx)),mf=this.M*b/this.WB,mr=this.M*a/this.WB,Ff=clamp(-vfl*mf/dt*.42,-fmF,fmF)-0,Fr=clamp(-vr*mr/dt*.42,-fmR,fmR);
    this.skid=Math.abs(vfl)+Math.abs(vr);const dr=sp>.02?-Math.sign(this.vs)*Math.min(drag+sp*sp*6+this.resist,sp*this.M/dt*.9):0;
    const FL=grip*0+rx+fx*cs-Ff*sn+gl+dr,FS=Ff*cs+fx*sn+Fr+gs;const ax=FL/this.M+this.wy*this.vx,ay=FS/this.M-this.wy*this.vs;
    this.vs+=ax*dt;this.vx+=ay*dt;this.wy+=((Ff*cs+fx*sn)*a-Fr*b)/this.Iz*dt;if(sp<.05&&this.pedal<.03&&Math.abs(gl)<cap){this.vs*=1-6*dt;this.wy*=1-6*dt}
    this.wp+=-(grip+dr)*.55/14500*dt*.9;this.wr+=-(FS)*.42/6200*dt*.5;this.acc=ax;
    // CG moves, the origin (rear axle) follows
    const cx=this.x+f[0]*this.cg,cz=this.z+f[1]*this.cg;this.yaw+=this.wy*dt;const nx=cx+(f[0]*this.vs+l[0]*this.vx)*dt,nz=cz+(f[1]*this.vs+l[1]*this.vx)*dt;this.x=nx-Math.sin(this.yaw)*this.cg;this.z=nz-Math.cos(this.yaw)*this.cg;this.odo+=sp*dt;
    for(const [i,q] of this.wheels.entries()){const s=(i<2?this.vs*cs+vf*sn:this.vs+(i%2?1:-1)*this.wy*q.x*-1*0)+(Math.sign(Fd||0)*this.slip*3.2);q.om=this.brake>.85&&sp>.6&&q.mu<.5?q.om*.9:s/q.R;q.rot+=q.om*dt}
    this.shake=this.run?(1-this.rpm/2600)*.0011+.0006*this.load:0}
  /** press tyre tracks into the snow, once a frame */
  tracks(){for(const [i,q] of this.wheels.entries()){if(q.N<200)continue;const [a,b]=this.pt(q.x,q.z);if(Math.abs(this.vs)>.02||Math.abs(this.wy)>.01||q.dep>.2)this.snow.press(a,b,this.yaw+(i<2?this.steer:0),q.w,q.rot*q.R,q.N/20000)}}
  /** solid things. boxes: {x,z,yaw,hw,hl,kind,ref} circles: {x,z,r,kind,ref} */
  collide(near,parts){let out=null;for(const p of parts){const [px,pz]=this.pt(0,p.z),B={x:px,z:pz,yaw:this.yaw,hw:p.hw,hl:p.hl};for(const o of near){const r=o.r!==undefined?boxCircle(B,o):boxBox(B,o);if(!r)continue;const [nx,nz,d]=r;
      const f=[Math.sin(this.yaw),Math.cos(this.yaw)],l=[Math.cos(this.yaw),-Math.sin(this.yaw)],vx=f[0]*this.vs+l[0]*this.vx,vz=f[1]*this.vs+l[1]*this.vx,vn=vx*nx+vz*nz;if(o.soft){out={o,v:Math.hypot(vx,vz),nx,nz};continue}
      this.x+=nx*d;this.z+=nz*d;if(vn<0){const k=-vn*1.12;const ax=vx+nx*k,az=vz+nz*k;this.vs=ax*f[0]+az*f[1];this.vx=ax*l[0]+az*l[1];const rx=px-this.x-f[0]*this.cg,rz=pz-this.z-f[1]*this.cg;this.wy=clamp(this.wy+(rz*nx-rx*nz)*k*.16,-1.2,1.2)}out={o,v:Math.max(0,-vn),nx,nz}}}return out}
}
const ax=y=>[[Math.cos(y),-Math.sin(y)],[Math.sin(y),Math.cos(y)]];
export function boxBox(a,b){const dx=a.x-b.x,dz=a.z-b.z;if(dx*dx+dz*dz>(a.hw+a.hl+b.hw+b.hl)**2)return null;let m=1e9,N=null;const A=ax(a.yaw),B=ax(b.yaw);for(const [x,z] of [...A,...B]){const ra=a.hw*Math.abs(A[0][0]*x+A[0][1]*z)+a.hl*Math.abs(A[1][0]*x+A[1][1]*z),rb=b.hw*Math.abs(B[0][0]*x+B[0][1]*z)+b.hl*Math.abs(B[1][0]*x+B[1][1]*z),d=dx*x+dz*z,o=ra+rb-Math.abs(d);if(o<=0)return null;if(o<m){m=o;const s=d<0?-1:1;N=[x*s,z*s,o]}}return N}
export function boxCircle(a,c){const [u,v]=ax(a.yaw),dx=c.x-a.x,dz=c.z-a.z,p=dx*u[0]+dz*u[1],q=dx*v[0]+dz*v[1],cx=clamp(p,-a.hw,a.hw),cy=clamp(q,-a.hl,a.hl),ex=p-cx,ey=q-cy,d=Math.hypot(ex,ey);if(d>=c.r)return null;if(d<1e-5)return [-v[0]*Math.sign(q||1),-v[1]*Math.sign(q||1),c.r];const nx=-(u[0]*ex+v[0]*ey)/d,nz=-(u[1]*ex+v[1]*ey)/d;return [nx,nz,c.r-d]}
/** quick look-up of what is nearby */
export class Solids{constructor(){this.c=new Map();this.s=16}add(o){const r=o.r??Math.hypot(o.hw,o.hl);for(let i=Math.floor((o.x-r)/this.s);i<=Math.floor((o.x+r)/this.s);i++)for(let k=Math.floor((o.z-r)/this.s);k<=Math.floor((o.z+r)/this.s);k++){const q=i+','+k;(this.c.get(q)||this.c.set(q,[]).get(q)).push(o)}return o}
  near(x,z,r=6){const o=new Set();for(let i=Math.floor((x-r)/this.s);i<=Math.floor((x+r)/this.s);i++)for(let k=Math.floor((z-r)/this.s);k<=Math.floor((z+r)/this.s);k++)for(const q of this.c.get(i+','+k)||[])if(!q.gone)o.add(q);return [...o]}}
