// All sound is made live, no recordings. The machine itself runs in engine-worklet.js; this file places it round the listener and adds tyres, wind, beeper and horn.
const cl=(v,a,b)=>v<a?a:v>b?b:v;
export class Audio{
  constructor(){this.on=false;this.master=.8;this.fx=.9}
  start(){if(this.on)return;const C=this.c=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'}),out=this.out=C.createDynamicsCompressor();out.threshold.value=-14;out.ratio.value=5;this.m=C.createGain();this.m.gain.value=this.master;out.connect(this.m).connect(C.destination);this.fxm=C.createGain();this.fxm.gain.value=this.fx;this.fxm.connect(out);this.sfx=C.createGain();
    // everything outside passes through the cab walls
    this.wall=C.createBiquadFilter();this.wall.type='lowpass';this.wall.frequency.value=9000;this.sfx.connect(this.wall).connect(this.fxm);
    const len=C.sampleRate*3,b=C.createBuffer(1,len,C.sampleRate),d=b.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;this.noise=b;
    // the street answers back: a short, dull echo off houses and snow banks
    const ir=C.createBuffer(2,C.sampleRate*1.1,C.sampleRate);for(let k=0;k<2;k++){const q=ir.getChannelData(k);let l=0;for(let i=0;i<q.length;i++){const t=i/C.sampleRate;l+=((Math.random()*2-1)-l)*(.5*Math.exp(-t*3)+.05);q[i]=t<.018?0:l*Math.exp(-t*5.2)}for(const [t,v] of [[.031+k*.007,.5],[.058-k*.009,.38],[.094+k*.012,.25]])q[t*C.sampleRate|0]+=v}
    this.room=C.createConvolver();this.room.buffer=ir;this.wet=C.createGain();this.wet.gain.value=0;this.room.connect(this.wet).connect(out);
    this.crunch=this.loop(b,'bandpass',1500,.6);this.scrape=this.loop(b,'bandpass',3100,2.2);this.wind=this.loop(b,'bandpass',330,.7);this.tyre=this.loop(b,'lowpass',240,.8);this.on=true;
    C.audioWorklet.addModule(new URL('./engine-worklet.js',import.meta.url)).then(()=>{const n=this.eng=new AudioWorkletNode(C,'machine',{numberOfInputs:0,numberOfOutputs:4,outputChannelCount:[1,1,1,1]});
      // where each part sits on the tractor, how loud it is, and how much of it gets through the cab walls
      this.src=[{p:[-.62,2.6,1.55],g:1.0,cg:.62,cf:520},{p:[0,1.25,2.1],g:.95,cg:.50,cf:1500},{p:[0,.8,0],g:.8,cg:.95,cf:2400},{p:[0,1.0,-1.75],g:.9,cg:.60,cf:900}].map((o,i)=>{const f=C.createBiquadFilter(),b=C.createBiquadFilter(),g=C.createGain(),a=C.createStereoPanner(),w=C.createGain();f.type='lowpass';f.Q.value=.5;b.type='peaking';b.frequency.value=92;b.Q.value=.9;b.gain.value=0;g.gain.value=0;w.gain.value=.5;n.connect(f,i);f.connect(b).connect(g).connect(a).connect(this.fxm);g.connect(w).connect(this.room);return {...o,f,b,gn:g,a,w}})}).catch(e=>console.warn('Engine sound could not start',e))}
  loop(buf,type,f,q){const C=this.c,s=C.createBufferSource(),fl=C.createBiquadFilter(),g=C.createGain();s.buffer=buf;s.loop=true;fl.type=type;fl.frequency.value=f;fl.Q.value=q;g.gain.value=0;s.connect(fl).connect(g).connect(this.sfx);s.start(0,Math.random()*2);return {s,f:fl,g}}
  osc(type,f,lp){const C=this.c,s=C.createOscillator(),g=C.createGain();s.type=type;s.frequency.value=f;g.gain.value=0;if(lp){const l=C.createBiquadFilter();l.type='lowpass';l.frequency.value=lp;s.connect(l).connect(g)}else s.connect(g);g.connect(this.sfx);s.start();return {s,g}}
  set(p,v,t=.06){p.setTargetAtTime(v,this.c.currentTime,t)}
  update(tr,bl,ctl,view,wind,cam,body){if(!this.on)return;const r=tr.rpm,cab=view==='cab',sp=Math.abs(tr.vs),S=(p,v,t)=>this.set(p,v,t);S(this.m.gain,this.master);S(this.fxm.gain,this.hush?this.fx*.22:this.fx,.12);S(this.wall.frequency,cab?1150:9000,.12);const o=cab?.62:1,fl=cl(bl.flow/1.4,0,1.5);
    if(this.eng){this.eng.port.postMessage({rpm:r,load:tr.load,run:tr.run?1:0,start:tr.starting?1:0,pto:tr.ptoN,flow:fl,hop:cl(bl.hopper*1.5,0,1),speed:tr.vs,drive:cl(Math.abs(tr.Fd||0)/30000,0,1),hyd:Math.abs(bl.target-bl.h)>.01||ctl.chute||ctl.defl?1:0});
      const m=body.matrixWorld.elements,c=cam.matrixWorld.elements;for(const s of this.src){const [a,b,e]=s.p,x=m[0]*a+m[4]*b+m[8]*e+m[12]-c[12],y=m[1]*a+m[5]*b+m[9]*e+m[13]-c[13],z=m[2]*a+m[6]*b+m[10]*e+m[14]-c[14],d=Math.hypot(x,y,z)||1,side=(x*c[0]+y*c[1]+z*c[2])/d,front=-(x*c[8]+y*c[9]+z*c[10])/d;
        S(s.gn.gain,s.g*(tr.S.car?.3:1)*(cab?s.cg:cl(6/(d+2),.12,1.25)),.08);S(s.a.pan,cl(side*(cab?.42:.75),-1,1),.08);S(s.f.frequency,cab?s.cf:cl(15000-d*170,3500,15000)*(front<0?.72:1),.1);s.b.gain.setTargetAtTime(cab?5:0,this.c.currentTime,.1);S(s.w.gain,cab?.10:.5)}S(this.wet.gain,cab?.03:.16,.1)}
    const snow=cl((tr.wheels[2].dep||0)*14,0,1);S(this.crunch.g.gain,cl(sp*.4,0,1)*snow*.13*(.7+.3*Math.sin(performance.now()*.021*(1+sp)))*o);S(this.crunch.f.frequency,900+sp*150);S(this.tyre.g.gain,cl(sp/9,0,1)*(1-snow*.6)*.34*o);S(this.scrape.g.gain,bl.h>.9&&sp>.1?cl(sp*.4,0,1)*(1-cl(fl*2,0,.8))*.06*o:0);
    S(this.wind.g.gain,(.012+.012*wind+.0022*sp)*(cab?.6:1),.4);S(this.wind.f.frequency,260+80*Math.sin(performance.now()*.0004)+wind*30+sp*14,.5);
    if(tr.dir<0&&tr.run&&!tr.park&&sp>.05){const t=this.c.currentTime;if(!(this.nb>t)){this.nb=t+1;this.tone(1240,.42,cab?.010:.036,'square',0,cab?1300:1800)}}}
  tone(f,d,v,type='sine',at=0,lp=0){if(!this.on)return;const C=this.c,t=C.currentTime+at,s=C.createOscillator(),g=C.createGain();s.type=type;s.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.008);g.gain.setValueAtTime(v,t+Math.max(.01,d-.03));g.gain.linearRampToValueAtTime(0,t+d);let n=s;if(lp){const l=C.createBiquadFilter();l.type='lowpass';l.frequency.value=lp;s.connect(l);n=l}n.connect(g).connect(this.out);s.start(t);s.stop(t+d+.02)}
  /** parking sensor: slow at 2.5 m, solid under 40 cm */
  park(d){if(!this.on||d>2.5)return;const t=this.c.currentTime;if(this.np>t)return;const gap=d<.4?.09:.12+(d-.4)*.32;this.np=t+gap;this.tone(1980,d<.4?.085:.055,.028)}
  click(){this.tone(1900,.018,.05,'square',0,3200);this.tone(320,.03,.06,'triangle')}
  chime(){[659,784,988].forEach((f,i)=>this.tone(f,.38,.05,'sine',i*.11))}
  warn(){this.tone(740,.13,.06,'square',0,1700);this.tone(740,.13,.06,'square',.2,1700)}
  horn(on){if(!this.on)return;if(on&&!this.h){this.h=[338,427].map(f=>{const o=this.osc('sawtooth',f,1600);this.set(o.g.gain,.11,.012);return o})}else if(!on&&this.h){for(const o of this.h){this.set(o.g.gain,0,.03);o.s.stop(this.c.currentTime+.2)}this.h=null}}
  thud(v){if(!this.on)return;const C=this.c,t=C.currentTime,s=C.createBufferSource(),f=C.createBiquadFilter(),g=C.createGain();s.buffer=this.noise;f.type='lowpass';f.frequency.value=240+v*160;g.gain.setValueAtTime(cl(v*.35,.08,.8),t);g.gain.exponentialRampToValueAtTime(.001,t+.35);s.connect(f).connect(g).connect(this.out);s.start(t,Math.random());s.stop(t+.4);this.tone(58,.16,cl(v*.25,.05,.5),'sine')}
  crank(){this.tone(180,.03,.08,'square',0,900)}
}
