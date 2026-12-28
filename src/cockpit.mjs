import {fabrication, V, D, TAU, sides, profile, mix, smooth} from './pilot-kit.mjs';
import {makeDriver} from './pilot-driver.mjs';
import {makeInstruments} from './pilot-instruments.mjs';

// Seat stations: height, half width, loaded central surface, lateral return.
const spine = [
  [.227,.219,-.259,.098], [.270,.245,-.283,.153], [.321,.247,-.302,.159],
  [.376,.237,-.317,.152], [.426,.225,-.332,.142], [.514,.211,-.362,.133],
  [.580,.214,-.383,.116], [.638,.230,-.399,.091], [.684,.237,-.412,.071],
  [.736,.229,-.427,.074], [.779,.190,-.444,.081], [.810,.159,-.457,.084],
  [.852,.150,-.471,.065], [.980,.145,-.480,.052], [1.020,.131,-.486,.041],
  [1.045,.104,-.495,.026], [1.057,.062,-.501,.011], [1.060,.002,-.505,.003]
];
const pan = [
  [-.337,.209,.215,.084],[-.295,.232,.212,.111],[-.203,.243,.219,.127],
  [-.121,.249,.225,.133],[-.041,.244,.234,.120],[.049,.235,.247,.091],
  [.151,.222,.260,.069],[.203,.212,.256,.058],[.232,.193,.238,.049],
  [.244,.166,.212,.036]
];

function bucket(p,m,passenger) {
  const {violet, shadow, weave, gun, rubber, suede, hide, insert, edge, steel} = m;
  // Two independently contoured carbon sandwich shells, closed at the edges.
  for (const upright of [true,false]) {
    const stations = upright ? spine : pan;
    function surface(u,t,offset=0) {
      const [at,w,h,b] = profile(stations,t), x = u*w;
      const lift = b*(.194*u*u+.806*Math.abs(u)**3.72);
      return upright ? [x,at,h+lift+offset] : [x,h+lift+offset,at];
    }
    const min = stations[0][0], max = stations.at(-1)[0];
    for (const side of [-.024,-.045]) p.grid(weave,26,stations.length-1,
      (u,v,i,j)=>surface(u*2-1,stations[j][0],side), {uv:[20,upright?29:18]});
    for (const s of sides) {
      p.grid(gun,3,stations.length-1,(u,v,i,j)=>surface(s,stations[j][0],-.024-.021*u));
      p.tube(weave,u=>surface(s,mix(min,max,u),-.031),.009,36,7);
      const at = s===1 ? max : min;
      p.grid(weave,26,2,(u,v)=>surface(u*2-1,at,-.024-v*.021));
    }
    const lo = upright?.262:-.286, hi = upright?.793:.231;
    const pad = (u, t) => {
      const a = .017 * (1 - Math.min(1,Math.abs(u/.788))**3);
      const soften = .5+.5*smooth(lo,lo+.025,t)*smooth(0,.024,hi-t);
      const ribs = upright ? (violet?6:4) : (violet?5:3);
      const index = (t-lo)/(hi-lo)*ribs;
      const deboss = .005 * Math.exp(-((Math.sin(Math.PI*index)*4)**2));
      return surface(u,t,(a+.002)*soften-deboss-.014);
    };
    p.grid(insert,22,violet ? 48:32,(u,v)=>pad((2*u-1)*.81,mix(lo,hi,v)),{uv:[10,16]});
    for(const s of sides) {
      const bolster = (u,v) => {
        const t = mix(lo,hi,v), strength = Math.pow(Math.max(0,Math.sin(v*Math.PI)),.33);
        const roll = Math.sin(Math.PI*u);
        return surface(s*(.615+.385*u),t,-.022+(.048*roll**.67+.012*(1-u))*strength);
      };
      p.grid(hide,12,32,bolster,{uv:[5,17]});
      p.seam(suede,u=>bolster(.20,u),.0032,32);
      p.seam(edge,u=>bolster(.73,u),.00135,33);
      p.stitch(edge,u=>bolster(.675,u),50,.00076);
      p.seam(shadow,u=>pad(s*.595,mix(lo,hi,u)),.0021,27);
      if(violet) {
        p.seam(suede,u=>pad(s*.265,mix(lo,hi,u)),.0022,28);
        p.stitch(edge,u=>pad(s*.292,mix(lo,hi,u)),43,.00056);
      } else {
        p.grid(suede,4,22,(u,v)=>{
          const q=pad(s*(.096+.18*u),mix(lo,hi,v)); q[upright?2:1]+=.0015; return q;
        },{uv:[1.1,16]});
        p.seam(edge,v=>pad(s*.092,mix(lo,hi,v)),.0012,30);
      }
    }
  }
  for (const s of sides) {
    p.box(steel,[s*.154,.184,-.042],[.038,.027,.531],.007,2);
    p.box(shadow,[s*.154,.199,-.087],[.054,.018,.399],.005,2);
    p.at([s*.230,.246,-.157],[0,s*Math.PI*.5,0]).disk(gun,[0,0,0],.043,.013,16);
    const slot = p.at([s*.109,.748,-.409],[.27,0,-s*.123]);
    slot.box(weave,[0,0,.002],[.115,.069,.019],.021,5,.004);
    slot.box(steel,[0,0,.012],[.095,.050,.009],.018,4,.003);
    slot.box(shadow,[0,0,.017],[.080,.038,.008],.015,4,.002);
    // Through-bulkhead shoulder belt mounts, including the loaded strap run.
    p.box(gun,[s*.109,.665,-.658],[.083,.065,.032],.011,3,.004);
    p.disk(steel,[s*.109,.668,-.636],.016,.014,12);
    p.grid(m.belt,3,4,(u,v)=>[s*.109+(u-.5)*.054,.674+.075*v,-.631+.239*v],{uv:[2,7]});
    if (passenger) {
      // Relaxed webbing follows the empty seat. The latches rest on the pan.
      const drape = v=>{
        const [t,w,z,b] = profile(spine,mix(.747,.310,v));
        const x=.108+.054*Math.sin(v*Math.PI*.66);
        return V(s*x,t,z+b*(x/w)**3.33+.034-.009*Math.sin(v*Math.PI));
      };
      p.grid(m.belt,5,28,(u,v)=>drape(v).add(V((u-.5)*.045,0,.004*Math.sin(u*Math.PI))),{uv:[1.3,15]});
      p.seam(steel,v=>drape(v).add(V(s*.019,0,.001)),.00085,24);
      const lock = p.at(drape(.728),[.24,s*.36,s*.092]);
      lock.box(steel,[0,0,.008],[.057,.059,.012],.009,3,.002);
      lock.box(shadow,[0,0,.016],[.044,.035,.006],.005,2);
      lock.box(m.belt,[0,0,.019],[.042,.023,.006],.003,2);
      p.box(gun,[s*.161,.273,-.172],[.065,.082,.055],.01,2,.004);
      p.box(m.red,[s*.161,.316,-.17],[.043,.012,.033],.005,2);
    }
  }
  const head = p.at([0,.924,-.510],[-.067,0,0]);
  head.blob(suede,[0,0,0],[.136,.121,.046],24,16,.65);
  for(const s of sides) {
    head.seam(edge,u=>[s*(.103-.022*Math.cos(u*TAU)),.103*Math.sin((u-.5)*Math.PI),.030],.0013,22);
  }
  // Embroidered headrest motif.
  if (violet) {
    head.torus(edge,[0,.029,.0465],.043,.0015,32,5,.390);
    head.torus(hide,[0,.029,.0466],.037,.0012,28,4,.350);
    for (const s of sides) head.seam(edge,[[s*.019,.026,.047],[s*.055,.022,.044],[s*.077,.016,.042]],.0009,7);
  } else {
    head.seam(edge,[[-.025,.054,.045],[0,.061,.046],[.025,.054,.045],[.021,.022,.047],[0,.001,.047],[-.021,.022,.047],[-.025,.054,.045]],.0016,32);
    for (let i=-1;i<=1;i++) for (let j=0;j<(i===0?3:2);j++)
      head.at([i*.012,.043-j*.012,.047],[0,0,Math.PI/4]).box((i+j)%2 ? edge : steel,[0,0,0],[.008,.008,.001],.001,1);
  }
}

function door(p,m) {
  // Local +X runs forwards, -Z projects towards the cabin.
  const {violet, silver, steel, suede, edge, hide, weave, shadow, gun} = m;
  const skin = (u,v,recess=0) => {
    const z=mix(-.553,.599,u), y=mix(.187,.675,v);
    return [z,y,.012-.012*Math.sin(Math.PI*v)+.008*Math.cos(2*Math.PI*u)+recess];
  };
  p.grid(suede,18,10,(u,v)=>skin(u,v),{uv:[35,15]});
  p.box(weave,[.015,.668,.013],[1.158,.035,.042],.013,3,.006);
  const arc = t=>.585-.109*Math.sin(Math.PI*t)+(violet?.036:.022)*Math.sin(TAU*t);
  const mid = (u,v) => [mix(-.526,.536,u),mix(.333,arc(u),v),-.006-.018*Math.sin(Math.PI*v)-.009*Math.sin(Math.PI*u)];
  p.grid(hide,28,9,mid,{uv:[32,8]});
  p.seam(weave,u=>mid(u,1),.014,44);
  p.seam(m.trim,u=>[mix(-.526,.536,u),arc(u)+.004,-.026],.003,48);
  p.stitch(edge,u=>mid(u,.895),91,.0009);
  p.seam(steel,u=>[mix(-.479,.452,u),.620+.024*Math.cos(TAU*u),-.013],.0035,32);
  const console = p.at([-.018,.415,-.037],[0,0,.126]);
  console.box(weave,[0,0,0],[.559,.084,.082],.037,5,.012);
  console.box(suede,[0,.027,-.009],[.546,.046,.073],.022,5,.012);
  console.stitch(edge,[[-.234,.019,-.045],[.231,.019,-.045]],46);
  for (let i=0;i<2;++i) {
    console.box(gun,[.167+i*.043,.051,-.019],[.038,.016,.036],.006,2,.004);
    console.box(silver,[.162+i*.043,.059,-.020],[.019,.006,.028],.002,2);
  }
  p.tube(weave,[[.087,.491,-.017],[.016,.499,-.066],[-.138,.475,-.068],[-.194,.442,-.034]],.016,20,9);
  p.tube(violet?silver:steel,[[.085,.485,-.023],[.047,.486,-.066],[-.084,.466,-.075],[-.139,.442,-.059]],.007,14,8);
  const latch = p.at([.240,.565,-.017],[0,0,.167]);
  latch.box(shadow,[0,0,0],[.163,.062,.026],.028,5,.005);
  latch.box(silver,[0,0,-.013],[.122,.027,.019],.012,4,.006);
  latch.disk(m.red,[.055,.001,-.024],.004,.003,9);
  const speaker = p.at([.352,.355,-.026]);
  speaker.disk(weave,[0,0,0],.094,.021,32);
  speaker.disk(shadow,[0,0,-.011],.080,.003,32);
  for(let r=1;r<=7;r++) speaker.torus(gun,[0,0,-.012],r*.010,.00145,24,4);
  speaker.torus(violet?silver:steel,[0,0,-.011],.085,.003,32,7);
  speaker.disk(steel,[0,0,-.015],.018,.008,18);
  speaker.disk(shadow,[0,0,-.020],.010,.005,18);
}

function cell(p,m) {
  const {shadow, gun, suede, weave, steel, hide, edge, silver} = m;
  p.box(shadow,[0,.163,.090],[1.450,.016,1.736],.005,2);
  p.box(suede,[0,.342,.928],[1.441,.361,.045],.024,4);
  const wall=(u,v,offset=0)=>{
    const x = (2*u-1)*(.723-.163*smooth(.55,1,v));
    const y = .164+v*(.893-.072*(2*u-1)**4);
    return [x,y,-.787+.165*v+offset];
  };
  p.grid(suede,30,12,(u,v)=>wall(u,v),{uv:[42,26]});
  for (const v of [.238,.562,.829]) p.seam(weave,u=>wall(u,v,.005),.009,20);
  for (const side of sides) {
    const foot = p.at([D*side,0,0]);
    foot.box(m.rubber,[0,.173,.48],[.506,.009,.637],.004,2);
    foot.box(gun,[0,.180,.535],[.383,.006,.260],.003,2);
    for(let i=0;i<9;i++) foot.box(shadow,[0,.184,.438+.024*i],[.342,.006,.007],.002,1);
    if (side<0) foot.box(m.suede,[0,.186,.521],[.466,.013,.383],.006,2);
    for (const s of sides) {
      foot.box(steel,[s*.214,.182,.313],[.009,.008,.274],.003,2);
    }
    // Complete internal door cards stop below the glass line.
    door(p.at([side*.704,0,0],[0,side*Math.PI*.5,0],[-side,1,1]),m);
    bucket(foot,m,side<0);
  }
  // Double-return structural tunnel, upholstered side caps and control bridge.
  const stations = [
    [-.705,.117,.475],[-.425,.099,.414],[-.240,.087,.374],[-.110,.084,.369],
    [.081,.088,.388],[.226,.096,.417],[.367,.105,.478],[.478,.125,.530],[.888,.141,.535]
  ];
  const surface=(u,v)=>{
    const [z,w,h]=profile(stations,mix(-.701,.879,v));
    return V(u*w,h-.014*Math.abs(u)**5,z);
  };
  for (const s of sides) {
    p.grid(hide,8,24,(u,v)=>{
      const a=surface(s,v); a.y=mix(.165,a.y,u); a.x+=s*.006*Math.sin(u*Math.PI); return a;
    },{uv:[7,47]});
    p.seam(steel,u=>surface(s,u),.004,42);
    p.seam(edge,u=>surface(s*.91,u),.0014,42);
  }
  p.grid(weave,14,34,(u,v)=>surface(u*2-1,v),{uv:[6,47]});
  const armrest = p.at([0,.386,-.245],[-.108,0,0]);
  armrest.box(suede,[0,0,0],[.157,.055,.317],.022,5,.014);
  for (const s of sides) armrest.stitch(edge,[[s*.057,.0275,-.115],[s*.057,.0275,.117]],24);
  if(m.violet) {
    // Exposed selector, milled guides and twin linkage rods.
    const g=p.at([0,.395,.076],[-.126,0,0]);
    g.box(silver,[0,0,0],[.134,.027,.256],.012,4,.006);
    g.box(shadow,[0,.011,0],[.111,.019,.226],.008,4,.004);
    for (const s of sides) {
      g.tube(steel,[[s*.032,.028,-.109],[s*.032,.028,.108]],.008,1,12);
      for(let i=-1;i<=1;i++) g.box(silver,[s*.042,.029,i*.080],[.031,.029,.018],.005,3,.003);
    }
    g.tube(m.trim,[[0,.026,-.028],[0,.104,-.050],[0,.157,-.048]],.009,12,14);
    g.at([0,.047,-.026],[0,Math.PI/2,0]).disk(silver,[0,0,0],.024,.087,24);
    g.blob(silver,[0,.166,-.049],[.031,.029,.032],20,14);
    g.at([0,.190,-.049],[Math.PI/2,0,0]).disk(hide,[0,0,0],.019,.006,22);
  } else {
    const g=p.at([0,.387,.059],[Math.PI/2-.133,0,0]);
    g.box(weave,[0,0,0],[.137,.242,.018],.022,4,.005);
    for (let j=0;j<2;++j) {
      const y=-.052+j*.104;
      g.disk(shadow,[0,y,-.010],.050,.011,32);
      g.disk(steel,[0,y,-.021],.041,.017,32);
      g.torus(m.trim,[0,y,-.029],.036,.0022,32);
      g.disk(j?m.red:suede,[0,y,-.031],.032,.011,32);
      g.torus(j?m.ice:gun,[0,y,-.037],.016,.0013,22,5);
      for(let i=0;i<20;++i) {
        const a=TAU*i/20;
        g.seam(silver,[[.040*Math.cos(a),y+.040*Math.sin(a),-.029],[.043*Math.cos(a),y+.043*Math.sin(a),-.020]],.0014,1);
      }
    }
  }
}

function rearView(p,m) {
  const mirror = p.at([.007,1.014,.147],[.087,-.105,0]);
  p.tube(m.gun,[[0,1.021,.163],[0,1.077,.174],[0,1.111,.117]],.012,13,10);
  p.box(m.shadow,[0,1.112,.113],[.074,.032,.062],.014,4,.005);
  mirror.box(m.weave,[0,0,0],[.222,.060,.033],.021,5,.007);
  mirror.box(m.rubber,[0,0,-.015],[.216,.055,.010],.019,5,.003);
  mirror.box(m.mirror(0x878e98),[0,.001,-.021],[.205,.046,.004],.016,6,.001);
  mirror.disk(m.lit(0x55e69e),[.094,-.018,-.023],.0016,.002,8);
}

export function makeCockpit(body,index) {
  const kit = fabrication(body,index);
  cell(kit.part,kit.m);
  rearView(kit.part,kit.m);
  const controls = makeInstruments(kit);
  const driver = makeDriver(kit,controls);
  kit.finish();
  function update(state) {
    const car = state.cars[index];
    controls.update(car,state);
    driver.update(car,state);
  }
  update({t:0, f:0, cars:[{},{}], events:{}, light:1, night:0});
  return {update, eye:driver.eye};
}
