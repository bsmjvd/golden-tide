import * as T from 'three';
import {V,TAU,sides,mix,clamp,smooth} from './pilot-kit.mjs';

// Horizontal shell tooling sections [height, transverse radius, sagittal
// radius, centre shift]. Deep chin bar, rising nape and a swept-back crown.
const form = [
  [-.131,.091,.109,.020],[-.126,.104,.137,.025],[-.116,.116,.149,.027],
  [-.094,.127,.157,.026],[-.070,.133,.160,.021],[-.047,.138,.159,.014],
  [-.019,.142,.155,.007],[.008,.143,.154,.004],[.034,.140,.154,-.001],
  [.056,.136,.150,-.006],[.077,.128,.142,-.010],[.098,.115,.130,-.015],
  [.116,.099,.112,-.019],[.131,.080,.093,-.021],[.143,.058,.069,-.023],
  [.151,.036,.043,-.024],[.155,.013,.017,-.024],[.1557,.0001,.0001,-.024]
];
function shell(a,h,lift=0) {
  let j=1;
  while(j<form.length-1 && form[j][0]<h) j++;
  const lo=form[j-1],hi=form[j], t=clamp((h-lo[0])/(hi[0]-lo[0]),0,1);
  const sn=Math.sin(a), cs=Math.cos(a), back=Math.max(-cs,0), chin=smooth(.02,.113,-h);
  const w=mix(lo[1],hi[1],t)+lift, d=mix(lo[2],hi[2],t)+lift;
  return V(w*sn*(1+.046*cs*cs), h+.031*chin*back*back,
    mix(lo[3],hi[3],t)+d*cs*(1+.086*sn*sn)+.005*chin*Math.max(cs,0)**12);
}

function visor(p,m) {
  const {violet, rubber, shadow, steel, silver, trim} = m;
  const glass = m.mirror(0xffffff);
  const palette=(violet?[0x27345d,0x563b87,0x1b233b,0x6c4779]:[0x553627,0x8a4f23,0x261921,0x5f4341]).map(c=>new T.Color(c));
  const point = (u,v,lift=0)=>{
    const s=2*u-1, t=Math.abs(s), a=s*(1.433-.053*Math.cos(v*Math.PI));
    const low=-.027+.015*t*t+.011*t**9-.004*Math.cos(Math.PI*s);
    const high=.057-.021*t*t-.014*t**12+.004*Math.cos(TAU*s);
    const h=mix(low,high,v);
    return shell(a,h,.005+lift+.002*Math.sin(v*Math.PI)+.004*(1-t*t));
  };
  p.grid(glass,52,12,(u,v)=>point(u,v),{tone:(u,v)=>{
    const k=clamp((v+.029*Math.sin(u*Math.PI))*2.92,0,2.999), j=Math.floor(k);
    return palette[j].clone().lerp(palette[j+1],k-j);
  }});
  for(const v of [0,1]) {
    p.seam(shadow,u=>point(u,v,-.003),.006,54);
    p.seam(steel,u=>point(u,v,.0004),.0015,48);
  }
  // Integrated anti-glare strip and the thin removable tear-off.
  p.grid(m.weave,48,3,(u,v)=>point(u,.861+v*.141,.0013),{uv:[13,.46]});
  p.seam(trim,u=>point(u,.850,.0012),.0011,52);
  p.seam(silver,u=>point(.065+.87*u,.043,.00028),.00058,40);
  for (const s of sides) {
    const pivot=p.at([s*.141,.006,.022],[0,-s*Math.PI*.5,0]);
    pivot.disk(shadow,[0,0,-.001],.025,.008,24);
    pivot.disk(steel,[0,0,-.005],.019,.005,24);
    pivot.torus(silver,[0,0,-.008],.0153,.0014,22,6);
    pivot.disk(rubber,[0,0,-.009],.011,.004,18);
    pivot.disk(trim,[0,0,-.012],.0068,.003,10);
    pivot.disk(shadow,[0,0,-.0135],.0035,.001,6);
    for(let j=0;j<3;j++) {
      const a=j*TAU/3;
      pivot.disk(silver,[Math.cos(a)*.021,Math.sin(a)*.021,-.0048],.0023,.002,9);
    }
    const catchPoint=point(.5+s*.354,.43,.0007);
    const catchPlate=p.at(catchPoint,[0,Math.PI+s*.943,0]);
    catchPlate.disk(shadow,[0,0,0],.007,.006,15);
    catchPlate.disk(silver,[0,0,-.003],.005,.003,13);
    catchPlate.disk(rubber,[0,0,-.005],.002,.001,6);
    const latch=p.at(shell(s*1.457,-.031,.004),[0,-s*1.704,s*.14]);
    latch.box(m.weave,[0,0,0],[.036,.012,.008],.005,3,.002);
    latch.box(m.red,[s*.009,0,-.005],[.012,.008,.005],.003,2);
  }
}

function intakes(p,m) {
  const {shadow, weave, silver, trim, rubber} = m;
  const chin = (u,v,lift=0)=>{
    const a=(u*2-1)*(.195+.088*v), h=-.103+.045*v+.007*(u*2-1)**2;
    return shell(a,h,.002+.007*Math.sin(v*Math.PI)+lift);
  };
  p.grid(weave,20,10,(u,v)=>chin(u,v),{uv:[2.7,1.45]});
  p.grid(shadow,18,5,(u,v)=>chin(.085+.83*u,.158+.69*v,.0009));
  for(let i=1;i<5;i++) p.seam(rubber,u=>chin(.076+.848*u,.08+i*.164,.0025),.0024,15);
  p.seam(weave,v=>chin(.5,v,.002),.0034,9);
  p.seam(silver,u=>chin(u,.97,.0017),.00098,18);
  for(const s of sides) {
    for(let j=0;j<3;j++) {
      const slot = u => shell(s*(.536+j*.145+.13*u),-.091+.032*u+.009*j,.0026);
      p.tube(shadow,slot,u=>.0046*(.36+.64*Math.sin(u*Math.PI)),10,8);
      p.seam(trim,u=>slot(u).add(V(0,.0027,.0004)),.00081,9);
    }
    const scoop = (u,v,h=0) => shell(s*(.38+.300*u+.136*v),.076+.035*v-.009*u,
      .0011+.006*Math.sin(Math.PI*u)**.55*(1-v)+h);
    p.grid(weave,8,7,(u,v)=>scoop(u,v));
    p.seam(shadow,u=>scoop(u,0),.00345,13);
    p.seam(silver,u=>scoop(u,.116,.0006),.001,13);
  }
  // A short trailing spoiler with a dark pressure relief slot at the nape.
  const wing = (u,v) => {
    const a=Math.PI+(2*u-1)*.942;
    return shell(a,.038+.043*v+.026*(2*u-1)**2,.002+.021*Math.sin(u*Math.PI)*(1-v)**2);
  };
  p.grid(weave,26,8,wing,{uv:[8,1.21]});
  p.seam(shadow,u=>wing(u,0),.0045,28);
  p.seam(trim,u=>wing(u,.1),.0012,28);
}

export function helmet(p,m) {
  const {violet, rubber, weave, silver, trim} = m;
  const base=m.gloss(violet?0x67269e:0xe5a11e);
  const black=m.gloss(violet?0x271039:0x10151d);
  const secondary=m.gloss(violet?0xb17ee6:0xffd580);
  const light=m.gloss(violet?0xffdeae:0xe9ecea);
  p.grid(base,64,form.length-1,(u,v,i,j)=>shell(TAU*u,form[j][0]),{wrap:true,uv:[26,10]});
  p.grid(weave,48,4,(u,v)=>shell(TAU*u,-.129+.014*v,.002),{wrap:true,uv:[21,.45]});
  p.tube(rubber,u=>shell(TAU*u,-.127,.001),.0065,54,8,{closed:true});
  p.blob(rubber,[0,-.117,.012],[.099,.024,.124],24,8,.79);
  for (const s of sides) {
    // Asymmetrically swept visor surround, with two inlaid pinstripes.
    const rise = t=>violet ?
      -.096+.049*Math.sin(2.72*t-.63)+.053*t :
      -.099+.074*Math.sin(2.67*t-.44)+.029*t;
    const stripe=(u,v,d=.0015)=>{
      const t=.024+u*.976, a=s*t*Math.PI;
      const lo=rise(t)+.011*Math.sin(8*t);
      return shell(a,lo+(.044+.013*Math.sin(t*4))*v,d);
    };
    p.grid(black,40,6,(u,v)=>stripe(u,v));
    p.grid(secondary,40,2,(u,v)=>stripe(u,.054+.124*v,.0024));
    p.seam(light,u=>stripe(u,.943,.0021),.0015,42);
    p.seam(silver,u=>stripe(u,-.064,.0019),.00084,42);
    // Shell racing bands diminish naturally as they reach the crown.
    for(const rear of [false,true]) {
      const apex=(u,v,d=.0015)=>{
        const y=mix(rear?.062:.065,.15538,v);
        const a = .036+.396*u+.164*v*v;
        return shell((rear?Math.PI:0)+s*a,y,d);
      };
      p.grid(black,9,16,(u,v)=>apex(u,v));
      p.grid(violet?light:secondary,3,16,(u,v)=>apex(.693+.18*u,v,.0024));
      p.seam(trim,v=>apex(1,v,.002),.0013,22);
    }
    const cheek = (u,v)=>shell(s*(1.61+.81*u),-.071+.019*v+.040*u,.002);
    p.grid(weave,12,3,cheek,{uv:[3.25,.67]});
    for(let i=0;i<4;i++) p.seam(light,u=>cheek(.279+i*.117+.069*u,.19+u*.62),.0014,4);
  }
  visor(p,m);
  intakes(p,m);
}
