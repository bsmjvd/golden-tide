import * as T from 'three';
import {D, V, X, Z, TAU, sides, mix, clamp} from './pilot-kit.mjs';
import {analogAtlas, minDial, maxDial, paganiGear, paganiBadge, jeskoCluster, jeskoConsole} from './pilot-faces.mjs';

// Front is +Z. All local instrument faces present towards -Z, the observer.
function dash(p,m) {
  const {violet, suede, weave, hide, steel, gun, silver, trim, edge, shadow} = m;
  const section=[
    [.414,.617],[.419,.524],[.436,.467],[.463,.446],[.510,.436],[.553,.423],
    [.585,.415],[.603,.416],[.620,.431],[.638,.469],[.647,.519],[.648,.582],
    [.639,.697],[.617,.853],[.59,.890],[.443,.898],[.414,.794],[.414,.617]
  ];
  const shape = (x,y,z) => {
    const a=Math.abs(x)/.717, arc=Math.sin(a*Math.PI);
    const eyebrow = Math.exp(-(((x-D)/.165)**2));
    return [x,y+.022*arc-.035*a**6+eyebrow*.019,
      z+(.062-.039*arc+.046*a**4-.045*eyebrow)*clamp((.91-z)*2.8,0,1)];
  };
  function panel(material,lo,hi) {
    p.grid(material,52,hi-lo,(u,v,i,j)=>shape(.716*(2*u-1),...section[lo+j]),
      {uv:[43,(hi-lo)*1.67]});
  }
  panel(weave,0,4); panel(hide,4,7); panel(suede,7,14); panel(shadow,14,17);
  // Swept dashboard welt, double-needle French seam and continuous top pad.
  const arc = (u,y,z)=>shape(.706*(u*2-1),y,z);
  p.seam(weave,u=>arc(u,.508,.433),.008,56);
  p.seam(violet?trim:steel,u=>arc(u,.516,.429),.0032,56);
  p.seam(hide,u=>arc(u,.632,.456),.0036,56);
  p.stitch(edge,u=>arc(u,.635,.461),170,.00083);
  p.stitch(edge,u=>arc(u,.639,.470),170,.00069);
  for(const s of sides) {
    const defrost=p.at([s*.310,.652,.764],[-.105,-s*.083,0]);
    defrost.box(shadow,[0,0,0],[.476,.012,.039],.006,3,.002);
    for(let i=-1;i<=1;i++) defrost.box(gun,[0,.005,i*.011],[.453,.006,.0035],.002,1);
    // Under-dash pan above the feet and a side outlet.
    p.box(shadow,[s*.401,.410,.633],[.599,.039,.324],.015,3,.007);
    const vent=p.at([s*.610,.564,.467],[.225,s*.142,0]);
    if(violet) turbine(vent,m,.061);
    else register(vent,m,.153,.054);
  }
  const passenger=p.at([-D,.579,.431],[.183,0,0]);
  if(violet) {
    passenger.disk(gun,[0,0,-.002],.074,.012,36,.275);
    passenger.torus(silver,[0,0,-.009],.070,.0035,40,6,.265);
    paganiBadge(passenger.at([0,0,-.011],[0,0,0],[1.49,1.48,1]));
  } else {
    register(passenger,m,.269,.033);
    passenger.seam(trim,[[-.124,.034,.000],[.081,.034,.002],[.135,.023,.003]],.0024,22);
  }
}

function turbine(p,m,r) {
  const {shadow, steel, gun, silver, weave, trim} = m;
  const k=r/.056, g=p.at([0,0,0],[0,0,0],[k,k,k]);
  g.lathe(weave,[0,0,0],[[-.029,.052],[-.025,.056],[-.011,.059],[.039,.061],[.048,.058]],32);
  g.disk(shadow,[0,0,-.020],.051,.005,30);
  g.torus(silver,[0,0,-.031],.048,.0051,36);
  g.torus(trim,[0,0,-.033],.043,.0015,32,6);
  g.torus(steel,[0,0,-.030],.040,.0018,28,5);
  for(let i=0; i<13; i++) {
    const a=i*TAU/13;
    g.grid(i%2?steel:gun,3,4,(u,v)=>{
      const angle=a+.25*v+.19*u, rr=.011+v*.030;
      return [rr*Math.cos(angle),rr*Math.sin(angle),-.033+.011*u+.003*v];
    });
  }
  g.disk(silver,[0,0,-.033],.012,.015,20);
  g.disk(shadow,[0,0,-.041],.008,.003,16);
  g.seam(trim,[[-.005,0,-.043],[.005,0,-.043]],.0011,1);
}

function register(p,m,w,h) {
  const {shadow, gun, silver, weave} = m;
  p.box(weave,[0,0,0],[w+.014,h+.016,.029],.014,4,.005);
  p.box(shadow,[0,0,-.014],[w,h,.014],.013,4,.002);
  for(let j=-1;j<=1;j++) p.box(gun,[0,j*h*.245,-.021],[w-.014,.0035,.009],.001,2);
  for(let i=-3;i<=3;i++) p.box(gun,[i*w*.119,0,-.020],[.003,h-.008,.006],.001,1);
  p.box(silver,[w*.077,0,-.026],[w*.253,.008,.009],.003,2,.001);
}

function analog(kit,updates) {
  const {part:p, m, joint} = kit, {silver, steel, gun, shadow, weave, trim} = m;
  const {f,uv} = analogAtlas();
  function gauge(base,id,r,read) {
    const face=base.at([0,0,0],[0,0,0],[r,r,r]);
    face.lathe(id<2?weave:gun,[0,0,0],[[-.18,.94],[-.10,1.008],[.18,1.04],[.68,1.01],[1.16,.76],[1.24,.006]],40);
    face.lathe(silver,[0,0,0],[[.020,.995],[-.135,1],[-.203,.994],[-.227,.953],[-.227,.914],[-.199,.881],[-.005,.88]],44);
    face.torus(trim,[0,0,-.202],.895,.018,42,6);
    face.torus(gun,[0,0,-.181],.879,.025,42,6);
    face.disk(shadow,[0,0,-.006],.900,.040,32);
    f.circle(face,.882,-.032,uv[id]);
    // Turned cap sits above an independently driven, counterweighted hand.
    face.disk(steel,[0,0,-.117],.132,.104,24);
    face.disk(trim,[0,0,-.178],.082,.034,20);
    const hand=joint('Dial '+id), needle=p.bone(hand);
    const origin=V(0,0,-.089*r).applyMatrix4(base.matrix);
    const fixed=new T.Quaternion().setFromRotationMatrix(base.matrix);
    needle.grid(m.lit(id<2?0xff5438:0xffbb61,1.31),1,3,(u,v,i,j)=>[
      r*(u*2-1)*[.044,.034,.015,.004][j],r*[-.233,.081,.62,.861][j],0]);
    needle.box(gun,[0,-.19*r,.012*r],[.070*r,.108*r,.026*r],.0006,2);
    hand.position.copy(origin);
    updates.push(car=>{
      const reading=clamp(read(car)||0,0,1);
      hand.quaternion.setFromAxisAngle(Z,mix(minDial,maxDial,reading)).premultiply(fixed);
    });
  }
  const binnacle=p.at([D,.703,.425],[.449,0,0]);
  binnacle.box(weave,[0,-.036,.030],[.349,.092,.079],.035,6,.011);
  gauge(binnacle.at([.087,0,0]),0,.071,car=>car.rpm/8000);
  gauge(binnacle.at([-.087,0,0]),1,.071,car=>car.speed*3.6/400);
  const gear=binnacle.at([0,-.017,-.019]);
  gear.box(silver,[0,0,0],[.043,.054,.012],.008,4,.003);
  gear.box(shadow,[0,0,-.005],[.039,.047,.003],.004,2);
  updates.push(paganiGear(gear));
  for (const s of sides) turbine(p.at([s*.062,.692,.502],[.287,0,0]),m,.051);
  const instrument=p.at([0,.542,.386],[.349,0,0]);
  instrument.box(weave,[0,0,.023],[.230,.239,.094],.061,6,.016);
  instrument.box(silver,[0,0,-.022],[.212,.228,.017],.059,5,.006);
  instrument.box(gun,[0,0,-.028],[.202,.214,.011],.055,6,.004);
  const read=[
    c=>.12+.70*(c.throttle||0)*(1-(c.shift||0)),c=>.783+.092*(c.rpm||0)/8000,
    c=>.764+.096*(c.rpm||0)/8000,c=>c.throttle
  ];
  for(let i=0;i<4;i++) {
    gauge(instrument.at([i%2?-.048:.048,(i<2?.046:-.044)+.011,-.034]),2+i,.042,read[i]);
  }
  for (let i=-3;i<=3;i++) {
    const g=instrument.at([i*.024,-.088,-.036]);
    g.disk(silver,[0,0,0],.010,.012,16);
    g.disk(shadow,[0,0,-.006],.007,.005,14);
    g.tube(i===0?m.red:silver,[[0,0,-.005],[0,.007,-.020]],.0038,1,7);
    g.blob(i===0?m.red:silver,[0,.007,-.020],[.005,.006,.005],8,5);
  }
  for (const s of sides) {
    const switchgear=p.at([s*.060,.421,.284],[.745,0,0]);
    switchgear.disk(gun,[0,0,0],.041,.023,24);
    switchgear.disk(silver,[0,0,-.011],.033,.020,24);
    switchgear.torus(trim,[0,0,-.021],.031,.002,22,6);
    switchgear.disk(shadow,[0,0,-.021],.024,.009,22);
    switchgear.seam(m.ice,[[0,.013,-.026],[0,.019,-.026]],.0015,1);
  }
}

function digital(kit,updates) {
  const {part:p,m}=kit,{suede,weave,steel,gun,shadow,silver}=m;
  const cluster=p.at([D,.699,.426],[.445,0,0]);
  cluster.box(weave,[0,0,.036],[.263,.132,.081],.029,5,.012);
  cluster.box(steel,[0,0,.002],[.247,.116,.012],.020,4,.004);
  cluster.box(shadow,[0,0,-.005],[.235,.105,.009],.011,4,.003);
  cluster.box(suede,[0,.064,.011],[.260,.023,.101],.010,5,.006);
  updates.push(jeskoCluster(cluster));
  const panel=p.at([0,.550,.383],[.411,0,0]);
  panel.box(weave,[0,0,.041],[.206,.274,.087],.023,5,.013);
  panel.box(steel,[0,0,.001],[.193,.263,.017],.023,5,.005);
  panel.box(shadow,[0,0,-.009],[.185,.254,.011],.020,5,.004);
  jeskoConsole(panel);
  for (const s of sides) {
    const vent=panel.at([s*.133,.016,.014],[0,0,s*1.411]);
    register(vent,m,.174,.039);
    const knob=panel.at([s*.074,-.133,-.022]);
    knob.disk(shadow,[0,0,0],.027,.034,26);
    knob.disk(silver,[0,0,-.019],.025,.024,26);
    knob.torus(m.trim,[0,0,-.031],.022,.0015,22,6);
    knob.disk(gun,[0,0,-.031],.020,.008,20);
    knob.seam(m.ice,[[0,.010,-.036],[0,.017,-.036]],.0012,1);
  }
}

function kShield(p,m) {
  const shield=[[-.019,.018,0],[0,.024,0],[.019,.018,0],[.017,.001,0],[.010,-.014,0],[0,-.022,0],[-.010,-.014,0],[-.017,.001,0]];
  p.tube(m.silver,shield,.0019,34,6,{closed:true});
  for(let i=-1;i<=1;i++) for(let j=0;j<(i===0?3:2);j++) {
    const y=.012-j*.011;
    p.at([i*.010,y,0],[0,0,Math.PI/4]).box((i+j)%2?m.gun:m.trim,[0,0,0],[.007,.007,.002],.0006,1);
  }
}

function wheel(p,m,r) {
  const {violet,hide, steel, silver, gun, rubber, weave, shadow, trim}=m;
  // The nine and three hard points are used by the hand rig too.
  function rim(t) {
    const x=Math.cos(t), y=Math.sin(t), a=violet?.025:.110;
    return [r*x*(1+a*y*y), r*y*(1-a*y**8-(y<0?.039:0)), -.004*y*y];
  }
  const thickness=t=>.0157+.0040*Math.cos(t)**6;
  p.tube(violet?hide:m.suede,t=>rim(TAU*t),t=>thickness(TAU*t),88,14,{closed:true,axis:Z});
  for (const s of sides) {
    const arc = t=>s*mix(violet?.714:.835,Math.PI-(violet?.714:.835),t);
    p.tube(weave,t=>rim(arc(t)),t=>thickness(arc(t))+.0009,28,12,{axis:Z});
    for(const a of [arc(0),arc(1)]) p.tube(trim,t=>rim(a-.013+.026*t),.0176,3,12,{axis:Z});
    p.stitch(m.edge,u=>{
      const a=TAU*u,[x,y,z]=rim(a);
      return [x-.012*Math.cos(a),y-.012*Math.sin(a),z+s*(thickness(a)*.672)];
    },113,.00079);
  }
  p.tube(m.mark,t=>rim(1.49+.162*t),.0178,6,14,{axis:Z});
  for(const s of sides) {
    // Different castings share the same clamp, collet and paddle spacing.
    const spoke=p.at([s*.078,-.000,.004],[0,0,s*.049]);
    spoke.box(violet ? silver:weave,[0,0,0],[.125,.064,.028],.021,4,.006);
    spoke.box(violet ? gun:steel,[0,0,-.013],[.115,.052,.016],.019,4,.005);
    spoke.box(rubber,[-s*.003,0,-.020],[.092,.041,.012],.017,4,.004);
    if(violet) {
      for(let i=-1;i<=1;i++) {
        const x=i*.022;
        spoke.disk(silver,[x,0,-.028],.0099,.009,16);
        spoke.disk(i===1?m.red:gun,[x,0,-.032],.0069,.005,12);
      }
      const web=p.at([s*.034,-.078,.009],[0,0,s*.38]);
      web.box(silver,[0,0,0],[.044,.139,.021],.018,5,.005);
      web.box(gun,[0,0,-.011],[.026,.089,.004],.012,4,.002);
      web.box(weave,[0,0,-.013],[.017,.075,.005],.008,4,.002);
    } else {
      spoke.disk(shadow,[s*.012,0,-.027],.029,.009,24);
      spoke.torus(steel,[s*.012,0,-.032],.025,.002,22);
      spoke.disk(gun,[s*.012,0,-.032],.021,.004,20);
      for(let i=0;i<4;++i) {
        const q=spoke.at([s*.012,0,-.035],[0,0,i*Math.PI/2]);
        q.seam(m.ice,[[-.003,.012,0],[0,.015,0],[.003,.012,0]],.00097,4);
      }
      spoke.disk(m.trim,[s*.012,0,-.035],.005,.003,12);
    }
    const paddle=p.at([s*.116,.014,.063],[0,s*.121,-s*.107]);
    paddle.box(violet ? silver : weave,[0,0,0],[.033,.144,.010],.016,4,.004);
    paddle.box(steel,[-s*.031,-.004,.002],[.044,.043,.011],.006,2,.003);
    paddle.seam(m.ice,[[-.006,.055,-.006],[.006,.055,-.006]],.0011,1);
    if(s<0) paddle.seam(m.ice,[[0,.049,-.006],[0,.061,-.006]],.0011,1);
  }
  if(violet) {
    p.disk(silver,[0,0,-.012],.058,.052,36);
    p.disk(rubber,[0,0,-.033],.052,.026,36);
    p.torus(trim,[0,0,-.046],.045,.0014,32,6);
    p.disk(gun,[0,0,-.046],.039,.005,32,.465);
    p.torus(silver,[0,0,-.049],.037,.0026,36,6,.429);
    paganiBadge(p.at([0,0,-.049]));
  } else {
    p.box(weave,[0,-.078,.009],[.062,.114,.030],.018,4,.006);
    p.box(steel,[0,-.090,-.006],[.047,.071,.013],.016,4,.004);
    p.box(shadow,[0,-.090,-.013],[.036,.059,.008],.013,4,.003);
    p.box(weave,[0,-.002,-.013],[.131,.121,.057],.042,7,.009);
    p.box(m.suede,[0,-.001,-.038],[.117,.108,.027],.042,7,.010);
    kShield(p.at([0,0,-.052]),m);
  }
}

export function makeInstruments(kit) {
  const {part:p,joint,m}=kit, updates=[];
  dash(p,m);
  if (m.violet) analog(kit,updates);
  else digital(kit,updates);
  const driverWheel = joint('Steering wheel and rim grips');
  const r=m.violet?.153:.150, q = new T.Quaternion().setFromAxisAngle(X,.252);
  const center=driverWheel.position.set(D,m.violet?.630:.637,.186);
  const fixed=p.at(center,q);
  fixed.lathe(m.gun,[0,0,0],[[.010,.027],[.030,.040],[.069,.040],[.072,.049],[.119,.049],[.132,.062],[.252,.069],[.339,.065]],28);
  for(let i=0;i<5;i++) fixed.torus(m.rubber,[0,0,.155+i*.014],.064+.001*i,.0045,24,6);
  for(const s of sides) {
    fixed.tube(m.gun,[[s*.026,0,.100],[s*.085,.002,.128],[s*.132,.020,.120]],.008,9,8);
    fixed.box(m.rubber,[s*.137,.025,.119],[.055,.020,.024],.009,4,.005);
  }
  wheel(p.bone(driverWheel),m,r);
  function update(car) {
    // A variable-rate quick rack, continuous through centre. A positive road
    // wheel angle turns towards +X, i.e. counterclockwise from the pilot.
    const steer = car.steer ?? ((car.wheels?.[0]?.steer||0)+(car.wheels?.[1]?.steer||0))*.5;
    const turn = -1.105*Math.atan(steer*(m.violet?9.8:10.45));
    driverWheel.quaternion.setFromAxisAngle(Z,turn).premultiply(q);
    for (const fn of updates) fn(car);
  }
  return {update,wheel:driverWheel,r,center};
}
