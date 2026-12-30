// The machine, sample by sample, on the audio thread. A straight-six turbo diesel: each cylinder fires on its own,
// pushes a pulse up the exhaust stack and rings the iron block. Around it: turbo, intake, cooling fan, gears, hydraulics, starter, blower.
// Four mono outputs so the game can place them round the listener: 0 exhaust, 1 engine bay, 2 driveline and hydraulics, 3 blower.
const TAU=Math.PI*2,cl=(v,a,b)=>v<a?a:v>b?b:v;
class Mode{ // one ringing note of the block or a panel
  constructor(f,q,g,sr){const r=Math.exp(-Math.PI*f/q/sr);this.a=2*r*Math.cos(TAU*f/sr);this.b=-r*r;this.g=g*(1-r)*2.2;this.y=0;this.z=0}
  run(x){const y=x*this.g+this.a*this.y+this.b*this.z;this.z=this.y;this.y=y;return y}}
class Svf{ // state-variable filter that can be swept every sample
  constructor(){this.l=0;this.b=0}
  set(f,q,sr){this.f=2*Math.sin(Math.PI*Math.min(f/sr,.16));this.q=1/q;return this}
  run(x){this.l+=this.f*this.b;const h=x-this.l-this.q*this.b;this.b+=this.f*h;return h}}
class Machine extends AudioWorkletProcessor{
  constructor(){super();const sr=this.sr=sampleRate;this.t={rpm:0,load:0,fuel:0,run:0,start:0,pto:0,flow:0,hop:0,speed:0,drive:0,hyd:0};this.s={...this.t};this.port.onmessage=e=>Object.assign(this.t,e.data);this.seed=22222;
    this.ph=0;this.cyl=0;this.amp=[1,.90,1.05,.93,1.02,.87];this.late=[0,.016,-.011,.020,-.014,.007];this.next=1;this.pulse=[];for(let i=0;i<4;i++)this.pulse.push({t:1e9,a:0,tau:.002});this.pi=0;
    this.knock=0;this.kd=0;this.tick=0;this.tp=0;
    this.block=[[390,7,.75],[690,9,.9],[1130,11,1],[1720,13,.95],[2480,15,.8],[3350,17,.55],[4700,18,.32]].map(m=>new Mode(...m,sr));this.sheet=[[118,5,.8],[196,7,.6],[305,8,.45]].map(m=>new Mode(...m,sr));
    this.pipe=new Float32Array(4096);this.w=0;this.refl=0;this.lp1=0;this.lp2=0;this.dc=0;this.dcx=0;this.turbo=0;this.tph=0;this.tp2=0;this.fp=0;this.gp=0;this.pp=0;this.hp=0;this.sp=0;this.bp=0;this.wob=0;this.wt=0;this.k=0;this.brown=0;this.env=0;this.bl=0;this.auger=0;this.clank=0;
    for(const n of ['roar','intake','fan','whis','flow','chute','grind','bay'])this[n]=new Svf()}
  rnd(){this.seed=(this.seed*1664525+1013904223)|0;return this.seed/2147483648}
  process(_,out){const [X,M,D,B]=out.map(o=>o[0]);if(!X)return true;const {s,t,sr}=this,n=X.length,k=1-Math.exp(-n/sr/.028);for(const q in t)s[q]+=(t[q]-s[q])*(q==='load'?k*.16:q==='flow'?k*.3:k);
    const rpm=Math.max(0,s.rpm),live=t.run?cl((rpm-150)/260,0,1):0,load=cl(s.load,0,1.1),r=cl(rpm/2100,0,1.1),dt=1/sr;
    // turbo: a heavy little wheel, about a second behind the engine
    const goal=cl(.10*r+.95*r*r*(.22+.78*load),0,1.05)*live;this.turbo+=(goal-this.turbo)*(1-Math.exp(-n/sr/(goal>this.turbo?.75:1.25)));const T=this.turbo;
    // slow, irregular hunting keeps it from sounding like a machine-made loop
    if((this.wt-=n/sr)<0){this.wt=.12+.25*Math.abs(this.rnd());this.wg=this.rnd()*(.010-.007*r)}this.wob+=((this.wg||0)-this.wob)*k*.5;
    const inc=rpm*(1+this.wob)/60*3/sr,push=(.30+.70*load)*(.62+.38*r),blowdown=.0019-.0009*r,roarF=260+520*r+420*load,delay=sr*.0071,bright=.16+.20*r+.30*load;
    this.roar.set(roarF,.8,sr);this.intake.set(210+330*r,1.3,sr);this.fan.set(240+560*r,.7,sr);const wf=900+4300*T;this.whis.set(wf,14,sr);this.bay.set(1500+900*r,.6,sr);
    const pto=s.pto,flow=cl(s.flow,0,1.8);this.flow.set(500+900*pto,.6,sr);this.chute.set(2100+500*flow,.8,sr);this.grind.set(150+60*pto,1.5,sr);
    const starter=t.start&&rpm<620?cl(1-(rpm-420)/200,0,1):0;
    for(let i=0;i<n;i++){const w=this.rnd();this.brown+=(w-this.brown)*.06;this.ph+=inc;
      // --- a cylinder fires
      if(this.ph>=this.next){this.cyl=(this.cyl+1)%6;const base=Math.floor(this.ph+.5);this.next=base+1+this.late[this.cyl];const c=this.amp[this.cyl]*(1+this.rnd()*(.09-.05*load)),p=this.pulse[this.pi=(this.pi+1)&3];p.t=0;p.a=c*(live*push+(1-live)*.10*cl(rpm/250,0,1));p.tau=blowdown*(1+this.rnd()*.05);
        // diesel knock: sharpest at light load, when the fuel lights late and all at once
        this.knock=c*live*(.50+.30*load-.16*r)*(1+this.rnd()*.28);this.kd=Math.exp(-1/(sr*(.00042-.00010*load)))}
      // valve gear and injectors tick between the firings
      this.tp+=inc*2;if(this.tp>=1){this.tp-=1;this.tick=(.09+.10*r)*cl(rpm/500,0,1)*(1+this.rnd()*.5)}
      // --- exhaust: pressure pulses, gas noise riding on them, then the stack's own resonance
      let e=0;for(const p of this.pulse){if(p.t<.05){const u=p.t/p.tau;e+=p.a*(u*Math.exp(1-u)-.30*(u*.36)*Math.exp(1-u*.36));p.t+=dt}}
      this.env+=(Math.max(0,e)-this.env)*.02;this.roar.run(w);const gas=this.roar.b*(this.env*2.6+.16*T*live)*(.30+1.0*load);let x=e*1.15+gas;
      const L=delay,rd=this.w-L+4096*2,i0=Math.floor(rd),fr=rd-i0,ret=this.pipe[i0&4095]*(1-fr)+this.pipe[(i0+1)&4095]*fr;this.refl+=(ret-this.refl)*.20;x-=this.refl*.50;this.pipe[this.w&4095]=x;this.w=(this.w+1)&4095;
      this.lp1+=(x-this.lp1)*bright;this.lp2+=(this.lp1-this.lp2)*Math.min(.9,bright*1.6);let y=this.lp2;const hp=y-this.dcx+.9975*this.dc;this.dcx=y;this.dc=hp;y=hp*(1+.5*load);X[i]=y*3.0/(1+Math.abs(y)*1.7);
      // --- engine bay: the block ringing, tin covers, fan, intake
      const hit=this.knock*w;this.knock*=this.kd;const tk=this.tick*w;this.tick*=.985;let m=0;for(const b of this.block)m+=b.run(hit*3.6+tk*3.4);let q=0;for(const b of this.sheet)q+=b.run(e*.045+hit*.35);
      this.fp+=rpm/60*1.15*7/sr;if(this.fp>1)this.fp-=1;this.fan.run(w);const fan=this.fan.b*r*r*r*.34*(1+.35*Math.sin(TAU*this.fp))+Math.sin(TAU*this.fp)*r*r*r*.028;
      this.intake.run(w);const suck=this.intake.b*(.05+.30*T)*live*(1+.55*Math.sin(TAU*this.ph));
      // the whistle: two close tones and a narrow band of air noise
      this.tph+=wf/sr;if(this.tph>1)this.tph-=1;this.tp2+=wf*1.497/sr;if(this.tp2>1)this.tp2-=1;this.whis.run(w);const wh=T*T*(Math.sin(TAU*this.tph)*.030+Math.sin(TAU*this.tp2)*.009+this.whis.b*.030);
      this.bay.run(w);M[i]=m*.95+q*.55+fan+suck+wh+this.bay.b*.012*r*live;
      // --- gears, hydraulics, starter
      const v=Math.abs(s.speed),dr=Math.abs(s.drive);this.gp+=(70+v*96)/sr;if(this.gp>1)this.gp-=1;const gear=cl(v*.5,0,1)*(.010+.030*dr)*(Math.sin(TAU*this.gp)+.5*Math.sin(TAU*this.gp*2+.6)+.22*Math.sin(TAU*this.gp*3.0));
      this.hp+=rpm/60*9/sr;if(this.hp>1)this.hp-=1;const hy=(.004*live+.055*s.hyd)*(Math.sin(TAU*this.hp)+.5*Math.sin(TAU*this.hp*2)+.3*Math.sin(TAU*this.hp*4)+.25*w);
      let st=0;if(starter>0){this.sp+=(260+rpm*2.7)/sr;if(this.sp>1)this.sp-=1;const comp=.62+.38*Math.cos(TAU*this.ph);st=starter*comp*((this.sp*2-1)*.16+Math.sin(TAU*this.sp*2)*.09+w*.045)}D[i]=gear+hy+st;
      // --- blower: five paddles, a gearbox, the auger, snow hammering the housing and hissing up the chute
      if(pto>.01){this.bp+=pto*8.92/sr;if(this.bp>1)this.bp-=1;const bf=(this.bp*5)%1,pad=Math.exp(-bf*5)*(1+.12*Math.sin(TAU*this.bp));this.flow.run(w);this.chute.run(w);this.grind.run(w);this.pp+=pto*8.92*33/sr;if(this.pp>1)this.pp-=1;
        this.auger+=pto*2.05/sr;if(this.auger>1){this.auger-=1;this.clank=.5+.5*Math.abs(this.rnd())}this.clank*=.9992;
        const p2=pto*pto;B[i]=p2*((pad-.2)*.42+this.flow.b*(.12+.30*pad)*(1+.8*flow)+Math.sin(TAU*this.pp)*.020*(1+flow*.5)+Math.sin(TAU*this.pp*2)*.007)+pto*(this.chute.b*.34*cl(flow*1.3,0,1.3)*(.7+.6*pad)+this.grind.b*.60*cl(flow+s.hop,0,1.5)*(.6+.8*Math.abs(this.brown)*3)+this.grind.b*this.clank*.22)}else B[i]=0}
    return true}
}
registerProcessor('machine',Machine);
