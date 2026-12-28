import {flight,mix,randomStream,sat,smooth} from './spray-motion.mjs';

const {abs,sin,cos,exp,sqrt,min,max}=Math;
const bell=x=>exp(-x*x);
const SEA=-22.65;

// Inverse of the phase in sim.water. Its 17.8 m/s is the propagation of
// the pressure front, NOT the velocity of a parcel of water in the wash.
const phase=z=>3.73+.041*sin(z*.61)+.056*sin(z*.17);
function front(flow,z,t,delay) {
  return flow.edge(z)-17.8*(t-phase(z)-delay);
}

// A short section of the incoming wave steepens against the exposed hull.
// The upper edge continues as a ballistic sheet rather than sliding down
// the outside with the back of the crest.
function crest(flow,t,z,sea,v) {
  const age=t-phase(z),s=z-173.2-8.6*age;
  const pressure=bell(s/33)*smooth(-1.86,.21,age)*smooth(2.98,.73,age);
  const wind=z-7.3*t;
  const surge=sin(.27*wind-.8*t)*cos(.51*wind+.45*t);
  const fold=.38*sin(.42*wind)+.53*sin(1.17*wind+.76*t)+.35*cos(2.56*wind)+.223*sin(5.28*wind+2.41*t)+.38*surge;
  const runUp=pressure*(29.16+1.84*fold+.92*sin(.17*wind-1.2)+.61*surge);
  const distance=max(.0,-age*14.3)+2.28-.91*pressure+.32*fold;
  v.x=flow.edge(z)+distance;
  v.y=sea-1.48+runUp; v.z=z;
  v.vx=-6.68-4.78*pressure-1.23*fold;
  v.vy=1.14+1.03*fold-.97*max(0,age-.52);
  v.vz=5.47+1.72*fold+.91*sin(.39*wind);
  v.fold=fold; v.height=runUp;
  v.pressure=pressure;
  v.strength=smooth(-.43,1.42,v.y)*smooth(-.16,.18,age);
}

function waveBody(flow,t,sea) {
  const {sheets}=flow.draw;
  const v={},rows=338,columns=42;
  for(let j=0;j<=rows;j++) {
    const z=125+j*108/rows;
    crest(flow,t,z,sea,v);
    const e=flow.edge(z),q=v.pressure;
    const border=smooth(0,.14,j/rows)*smooth(1,.87,j/rows);
    for(let i=0;i<=columns;i++) {
      const u=i/columns,back=u<.62;
      const f=back?1-u/.62:(u-.62)/.38;
      const arc=sin(f*1.5707963);
      const rip=.31*sin(z*3.8-t*28.+15*f)+.24*cos(z*5.52-t*40.-21*f);
      const wave=.73*cos(z*.77-4.6*t+7*f)+.39*sin(1.68*z-9*t+16*f)+rip;
      const offset=back?(8.8*f+43*f*f):(-3.1*arc-1.04*sin(f*6.27));
      const curl=bell((f-.085)/.14)*q*(.37+.45*sin(1.31*z-10.11*t)+.29*cos(3.14*z-21.*t))**2;
      const ridge=back?(1-f*f*(2.04-1.04*f)):1-smooth(0,1,f);
      const y=sea-1.48+v.height*ridge+q*wave*arc+curl*(.53*rip-.8*arc);
      const x=max(e+.026-.92*curl,v.x+offset+q*wave*arc-1.53*curl);
      const crestFoam=.093+.69*bell(f*6.43)+.092*max(0,wave)+.136*curl;
      const opacity=border*smooth(.036,.39,q)*smooth(1,.82,f);
      sheets.put(x,y,z,z*.038-t*.237,1.46*u-t*.19,
        opacity*mix(1.28,2.18,smooth(.06,.61,f)),.087+.36*bell(f*8.8),crestFoam,.98);
    }
  }
  sheets.finish(columns+1);
}

function tumblingLip(flow,t,sea) {
  const {sheets,drops}=flow.draw;
  const p={},q={},last={};
  const rows=286,cols=30;
  for(let j=0;j<=rows;j++) {
    const z=135+88*j/rows;
    for(let i=0;i<=cols;i++) {
      const f=i/cols,age=1.54*f,birth=t-age;
      crest(flow,birth,z,sea,p);
      flight(p,age,.29,q);
      const k=sin(1.35*z-birth*5.9)+.67*sin(3.39*z-birth*19);
      const glow=p.strength*smooth(1,.73,f)*smooth(-.08,.31,q.y);
      const alpha=glow*(.83+.21*k);
      sheets.put(q.x,max(-.42,q.y),q.z,z*.075-.165*birth,-.91*birth+.09*k,
        alpha,.236+.565*f+.066*k,.49+.19*p.fold+.24*f,.14);
      // Long liquid threads survive in the stretched part of the falling lip.
      if(i&&j%3===0&&glow>.03&&last.a>.03) {
        const weight=smooth(.012,.34,f)*min(glow,last.a);
        drops.put(last.x,last.y,last.z,.013+.016*(.5+.5*cos(z)),
          q.x,q.y,q.z,.68*weight,.5+.49*sin(z),2,f);
      }
      last.x=q.x;last.y=q.y;last.z=q.z;last.a=glow;
    }
  }
  sheets.finish(cols+1);
}

function seedLip(flow) {
  const p={},rnd=randomStream(894745);
  for(let i=0;i<30500;i++) {
    const t=3.16+2.44*rnd(),z=139+77*rnd();
    crest(flow,t,z,SEA,p);
    const mist=rnd()<.215,seed=rnd();
    if(mist)p.strength=max(p.strength,.86*smooth(-2.9,1.08,p.y)*smooth(-.62,-.05,t-phase(z)));
    if(p.strength<.05) continue;
    p.x+=(rnd()-.5)*.39;
    p.y+=(rnd()-.5)*.55;
    p.vx+=(rnd()-.45)*7.6;
    p.vy+=mist?3.75+rnd()*7.6:rnd()*7.2-1.36;
    if(mist){p.vx-=rnd()*8.4;p.vz+=rnd()*5.13;p.y+=.4*seed}
    p.vz+=(rnd()-.5)*6.37;
    flow.release(t,p,mist?1.7+2.2*rnd():1.71-1.42*seed,
      mist?.582+1.347*seed:.005+.034*seed*seed,
      (mist?.29:.38+.28*seed)*p.strength,mist?1.21+1.03*rnd():2.3,mist?1:0,seed);
  }
}

// A centimetre-scale bore overtakes the bulk flow. A small amount is
// entrained in the foamy roller above the free surface. Only the leading
// edge rolls up; the deck shader owns the thin film and its drained tracks.
const lobes=[.076,.49,.72];
function bore(flow,t,number) {
  const {sheets}=flow.draw;
  const delay=lobes[number],rows=number?157:237,cols=number?9:17;
  for(let j=0;j<=rows;j++) {
    const z=128+104*j/rows,edge=flow.edge(z),center=front(flow,z,t,delay);
    const chop=.58*sin(2.92*z-8.31*t)+.27*sin(5.61*z-23.4*t)+.31*cos(1.07*z+10.7*t);
    const fade=smooth(0,.15,j/rows)*smooth(1,.82,j/rows)*smooth(10,9.34,t);
    for(let i=0;i<=cols;i++) {
      const u=2*i/cols-1;
      const offset=(number?1.58:1.9)*u+.71*u*u+.124*chop;
      const x=center+offset;
      const water=flow.water(x,z,t);
      const force=sat(-water.vx/9.6);
      const face=bell((u+.185)/.273);
      const eddy=sin(4.32*x-1.32*z+12.8*t);
      const h=(number?.050:.126)*(1+.41*chop+.18*eddy)*force;
      const y=.002+water.depth+face*h+.012*force*(1+eddy);
      const inboard=smooth(edge,edge-.46,abs(x));
      const strength=inboard*fade*smooth(-1,-.49,u)*smooth(1,.42,u)*sqrt(force);
      const overhang=(number?.024:.087)*face;
      sheets.put(x-overhang,y,z,.083*(x+7.6*t),.13*(z-2.85*t),
        strength*(.47+.64*face),.28+.21*abs(u)+.04*eddy,
        .28+.46*face+.11*chop,.035);
    }
  }
  sheets.finish(cols+1);
}

function seedBores(flow) {
  const p={},rnd=randomStream(187348);
  for(let i=0;i<39000;i++) {
    const t=3.72+5.83*rnd(),z=135+91*rnd();
    const delay=lobes[rnd()<.78?0:rnd()<.68?1:2];
    const x=front(flow,z,t,delay)+rnd()*.53-.34;
    if(abs(x)>flow.edge(z)-.037) continue;
    const w=flow.water(x,z,t),power=sat(-w.vx/9.6);
    if(power<.067||rnd()>1.8*power) continue;
    const mist=rnd()<.05,seed=rnd();
    p.x=x;p.y=w.depth+.068*power;p.z=z;
    p.vx=w.vx-(1.83+7.4*rnd())*power;
    p.vy=(.34+1.94*rnd())*power;
    p.vz=w.vz+(rnd()-.5)*4.4*power;
    flow.release(t,p,mist?6.5:2.17-1.58*seed,
      mist?.12+.25*seed:.0028+.0081*seed,
      (mist?.15:.26+.34*seed)*sqrt(power),.28+.35*rnd(),mist?1:0,seed);
  }
}

export function makeBreaker(flow) {
  seedLip(flow);
  seedBores(flow);
  return (t,sea=SEA)=>{
    if(t>1.72&&t<6.83) waveBody(flow,t,sea);
    if(t>3.4&&t<7.0) tumblingLip(flow,t,sea);
    if(t>3.62&&t<10) for(let i=0;i<lobes.length;i++) bore(flow,t,i);
  };
}
