// Every machine you can drive: size, weight, engine, grip and the boxes used for bumping into things. Metres, kilograms, seconds. +x is the driver's left, +z ahead, 0 the rear axle
const W=(t,b,Rf,Rr,wf,wr,kf,kr)=>[{n:'FL',x:t[0],z:b,R:Rf,w:wf,k:kf},{n:'FR',x:-t[0],z:b,R:Rf,w:wf,k:kf},{n:'RL',x:t[1],z:0,R:Rr,w:wr,k:kr},{n:'RR',x:-t[1],z:0,R:Rr,w:wr,k:kr}];
const T=(peak,at,red)=>n=>peak*(n<at?.45+.55*Math.max(0,n)/at:n<red?1-.35*(n-at)/(red-at):Math.max(0,.65*(1-(n-red)/(red*.1))));
/** lock: steering angle at a stand. rate: how fast the wheels turn, rad/s. side: the sideways pull, m/s2, that full lock is allowed to ask for at speed */
/** machines whose model files are in the game */
export const READY=['tractor','sierra','tundra','plow','grader'];
export const SPECS={
  tractor:{id:'tractor',name:'Tractor',tool:'blower',M:7700,cg:1.02,Iz:11500,Ip:14500,Ir:6200,h:.55,pivot:true,cvt:true,lock:.62,rate:.44,side:2.9,bare:1.0,snow:.62,deep:.55,wheels:W([.86,.88],2.58,.62,.86,.21,.26,2.1e5,3.3e5),damp:[9e3,1.3e4],idle:850,red:2350,brake:52000,push:46000,
    torque:n=>n<700?430*n/700:n<1500?430+(n-700)/800*390:n<2100?820-(n-1500)/600*200:Math.max(0,620*(1-(n-2100)/220)),
    boxes:[{z:2.15,hw:.48,hl:1.55},{z:2.58,hw:1.08,hl:.62},{z:.35,hw:.82,hl:.95},{z:0,hw:1.15,hl:.86},{z:-1.65,hw:1.2,hl:.72,tool:true}]},
  plow:{id:'plow',name:'City plow',tool:'blade',M:15500,cg:2.05,Iz:62000,Ip:58000,Ir:16000,h:.8,lock:.66,rate:.42,side:2.5,bare:.95,snow:.52,deep:.46,wheels:W([1.02,.93],4.6,.52,.52,.15,.28,3.6e5,5.4e5),damp:[2.6e4,3.4e4],idle:700,red:2200,brake:92000,push:88000,P:220000,top:16,work:9.5,gears:[6.6,4.1,2.6,1.7,1.12],final:4.6,torque:T(1250,1200,2100),
    blade:{z:6.72,hw:1.7,h:.98,swing:.56,cap:4.2,dir:-1},wing:{z:4.16,x:-2.12,hw:1.25,yaw:1.035,fold:-.47},boxes:[{z:-.35,hw:1.25,hl:1.75},{z:3.2,hw:1.2,hl:1.8},{z:5.3,hw:1.12,hl:.55},{z:6.68,hw:1.7,hl:.38,tool:true}]},
  grader:{id:'grader',name:'CAT grader',tool:'blade',M:19500,cg:2.0,Iz:106000,Ip:106000,Ir:18000,h:.8,lock:.72,rate:.40,side:2.2,bare:.95,snow:.56,deep:.5,wheels:W([1.128,1.128],6.136,.619,.619,.265,.265,4e5,6.6e5),damp:[3.1e4,4.2e4],idle:750,red:2200,brake:92000,push:98000,P:165000,top:12.5,work:7.5,gears:[7.4,4.6,3,1.9,1.25],final:5.2,torque:T(1050,1200,2100),
    blade:{z:7.87,hw:1.5,h:.93,swing:.5,cap:3.6,dir:-1},mold:{z:3.72,hw:1.75,yaw:.52},boxes:[{z:-.29,hw:1.39,hl:1.65},{z:2.03,hw:.87,hl:.67},{z:4.1,hw:.45,hl:1.4},{z:6.14,hw:1.39,hl:.64},{z:7.87,hw:1.5,hl:.3,tool:true}]},
  sierra:{id:'sierra',name:'GMC Sierra 2500 Denali',tool:'blade',M:4300,cg:2.18,Iz:9800,Ip:9200,Ir:2300,h:.72,lock:.60,rate:.52,side:3.4,bare:1.0,snow:.48,deep:.42,wheels:W([.875,.875],4.036,.433,.433,.137,.137,1.15e5,1.05e5),damp:[8e3,7.4e3],idle:680,red:3600,brake:34000,push:30000,P:300000,top:16,work:8.5,gears:[4.5,3.0,2.0,1.5,1.0],final:3.7,torque:T(1230,1600,3300),
    blade:{z:5.925,hw:1.245,h:.8,swing:.52,cap:1.9,dir:0},boxes:[{z:4.05,hw:1.02,hl:.98},{z:1.85,hw:1.02,hl:1.25},{z:-.4,hw:1.02,hl:1.02},{z:5.925,hw:1.245,hl:.28,tool:true}]},
  tundra:{id:'tundra',eye:-.085,name:'Toyota Tundra',tool:'blade',M:3000,cg:2.05,Iz:6600,Ip:6300,Ir:1700,h:.70,lock:.62,rate:.55,side:3.6,bare:1.0,snow:.47,deep:.40,wheels:W([.862,.862],3.701,.414,.414,.133,.133,8.6e4,7.6e4),damp:[6.4e3,5.8e3],idle:650,red:5200,brake:27000,push:21000,P:270000,top:16.5,work:8.5,gears:[4.4,2.6,1.75,1.3,1.0],final:4.1,torque:T(650,2200,4800),
    blade:{z:5.515,hw:1.143,h:.66,swing:.5,cap:1.35,dir:0},boxes:[{z:3.7,hw:1.01,hl:.95},{z:1.7,hw:1.01,hl:1.15},{z:-.25,hw:1.01,hl:.9},{z:5.515,hw:1.143,hl:.28,tool:true}]}};
const RIDE={bmw_x5:[2310,460000,750,2.97],bmw_m3:[1865,390000,650,2.86],merc_g:[2485,310000,610,2.89],merc_s:[2220,450000,900,3.17],audi_q8:[2315,440000,800,3.0],audi_a6:[1835,250000,500,2.92],lexus_rx:[2160,273000,550,2.85],lexus_lx:[2610,305000,650,2.85],toyota_rav4:[1720,163000,221,2.69],toyota_highlander:[1970,220000,357,2.85],toyota_camry:[1580,151000,250,2.82]};
/** a parked car from the street, once you get in. `m` holds the wheels measured from its model */
export function carSpec(id,name,L,w,m){const [M,P,tq,wb0]=RIDE[id]||[1900,220000,400,2.85],wb=m?.wb||wb0,R=m?.R||.36,tr=m?.track||w/2-.13,mid=m?.mid??0,z0=L/2+mid,z1=mid-L/2,cg=wb*.52;
  return {id,name,tool:null,car:true,M,cg,Iz:M*1.75,Ip:M*1.6,Ir:M*.42,h:.55,lock:.60,rate:.56,side:4.0,bare:1.0,snow:.45,deep:.36,wheels:W([tr,tr],wb,R,R,.12,.12,M*27,M*27),damp:[M*2.2,M*2.2],idle:720,red:6400,brake:M*8.6,push:M*7,P,top:18,work:18,gears:[4.4,2.7,1.8,1.3,1.0],final:3.5,torque:T(tq,2000,5800),
    // the nose and tail are narrower than the doors
    boxes:[{z:(z0+z1)/2,hw:w/2-.02,hl:L/2-.62},{z:z0-.5,hw:w/2-.09,hl:.36},{z:z0-.09,hw:w/2-.30,hl:.09},{z:z1+.45,hw:w/2-.09,hl:.32},{z:z1+.07,hw:w/2-.26,hl:.07}]}}
