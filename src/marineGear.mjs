// Original yacht hardware in metres. The profiles in this file are also the
// inputs to the strict Sculta solid checks in qa/yacht-cad.mjs.
import * as T from 'three';
import {P, Batch, tau, mix, pose, pointOnCircle, cornerLoop, path, steps, bezier, value} from './marineMesh.mjs';

export const capstanProfiles={
  pedestal:[[.583,.018],[.609,.028],[.615,.038],[.615,.075],[.604,.089],[.596,.092],[.502,.092],[.486,.098],[.461,.12],[.454,.134],[.454,.174],[.448,.187]],
  drum:[[.455,.202],[.481,.21],[.494,.222],[.497,.243],[.491,.261],[.475,.269],[.396,.281],[.357,.294],[.327,.322],[.308,.36],[.297,.412],[.294,.47],[.294,.641],[.302,.707],[.312,.738],[.338,.766],[.385,.791],[.469,.805],[.482,.813],[.491,.828],[.491,.84]],
  crown:[[.479,.863],[.489,.877],[.49,.899],[.482,.914],[.449,.93],[.418,.936],[.367,.942],[.346,.944]],
  clutch:[[.172,.948],[.181,.954],[.178,.98],[.156,.996],[.147,.999]],
};
export const capstanRadius=.615;
export const chock={
  outer:[1.36,.594,.264], aperture:[.984,.313,.15],
  depth:.296, mount:.082, boreLift:.014, bevel:.046,
};
export function chockSections(inner){
  const [w,h,r]=inner?chock.aperture:chock.outer, b=chock.bevel,L=chock.depth/2;
  const rim=(dir,i)=>{
    const theta=i*Math.PI/8, delta=(inner?1:-1)*b*(1-Math.cos(theta));
    return {z:dir*(L-b+b*Math.sin(theta)),w:w+delta*2,h:h+delta*2,r:r+delta,y:inner?chock.boreLift:0};
  };
  return [...steps(5,i=>rim(-1,4-i)),...steps(5,i=>rim(1,i))];
}

// Positions are in deck coordinates. Local +X is the long axis of a chock or
// hatch. Positive yaw swings that end toward the bow. No runtime path fitting.
export const courseFittings=[
  // kind        x       z      yaw (radians)  scale
  ['hatch',     2.7,   81.8,    .16,          1],
  ['winch',    13.1,   92.8,   -.10,           .93],
  ['chock',     5.9,  104.1,   -.38,           .92],
  ['hatch',    17.6,  110.5,   -.14,          1.03],
  ['bitts',    9.45,  123.7,   -.20,           .94],
  ['winch',    23.5,  133.5,    .18,          1],
  ['hatch',    14.4,  140.5,   -.47,          1.04],
  ['drain',    26.4,  146.7,   -.31,          1.15],
  ['drain',    12.7,   97.4,   -.26,           .93],
  ['chock',    50.5,  292.3,   -.24,          1.1],
  ['winch',    55.65, 299.8,    .24,          1.13],
  ['hatch',    44.3,  302.1,    .15,          1.15],
  ['bitts',    55.7,  311.9,    .38,           .98],
  ['winch',    39.3,  314.0,    .24,          1.09],
  ['drain',    46.8,  317.3,    .44,          1.11],
  ['winch',    48.43, 324.2,    .41,          1.12],
  ['hatch',    33.6,  324.7,    .33,          1.12],
  ['bitts',    30.9,  331.0,   -.25,          1.04],
  ['chock',    38.74, 334.3,    .12,          1.06],
  ['drain',    44.8,  337.0,    .14,           .90],
];

function stud(b,x,y,z,r){
  b.cyl(P.gun,x,y,z,r*1.23,r*.21,12);
  b.turn(P.inox,x,z,[[r,y+r*.18],[r,y+r*.69],[.82*r,y+.86*r]],6,true);
  b.cyl(P.tire,x,y+.859*r,z,r*.42,r*.03,6);
}
function fasteners(b,y,R,r,n,phase=0){
  for(let i=0;i<n;i++) stud(b,...pointOnCircle(0,y,0,R,(i+phase)*tau/n),r);
}
function capstan(b){
  b.shadow(0,0,1.68,1.68,.7);
  b.cyl(P.tire,0,0,0,.597,.024,48);
  for(const [name,profile] of Object.entries(capstanProfiles))
    b.turn(name==='clutch'?P.cham:P.inox,0,0,profile,64,true);
  b.turn(P.tire,0,0,[[.442,.184],[.439,.197],[.433,.206]],56);
  b.hoop(P.bright,0,.113,0,.471,.006,56);
  b.turn(P.gun,0,0,[[.485,.839],[.482,.849],[.483,.865]],56);
  b.turn(P.cham,0,0,[[.485,.847],[.486,.855]],56);
  b.cyl(P.gun,0,.941,0,.349,.008,48);
  b.cyl(P.pewter,0,.949,0,.324,.0035,48);
  b.hoop(P.bright,0,.952,0,.188,.009,40);
  b.cyl(P.gun,0,.998,0,.103,.003,32);
  b.cyl(P.inox,0,1,0,.086,.012,8);
  b.cyl(P.black,0,1.011,0,.049,.002,8);
  b.hoop(P.cham,0,.235,0,.495,.007,56);
  fasteners(b,.092,.546,.024,12,.5);
  fasteners(b,.952,.274,.017,8);
  // The drum takes five turns of 56 mm hawser. Follow the drum flare at the
  // lower cheek and taper the ends into the under-wind, keeping a clear deck.
  const N=5*68;
  const centre=(u,phase=0,detail=false)=>{
    const a=5*tau*u+.31,y=.372+u*.291;
    const winding=phase+u*49*tau;
    const r=.321+.013*Math.pow(1-u,10)+.003*Math.pow(u,9);
    return pointOnCircle(0,y+(detail?.025*Math.sin(winding):0),0,r+(detail?.025*Math.cos(winding):0),a);
  };
  b.tube(P.rope,path(N,u=>centre(u)),.028,9,false,true);
  for(const angle of [0,Math.PI])
    b.tube(value(P.rope,angle?.69:1.28),path(N,u=>centre(u,angle,true)),.0042,4);
}

function fairlead(b){
  b.shadow(0,0,1.98,.85,.65,.004,.31);
  b.plate(P.tire,0,0,0,1.55,.478,.023,.128,.006);
  b.plate(P.inox,0,.021,0,1.57,.48,.078,.14,.021);
  const loops=[];
  for(const inner of [false,true]){
    const rings=chockSections(inner).map(({z,w,h,r,y})=>
      cornerLoop(0,z,y,w,h,r,12).map(([x,zz,dy])=>[x,chock.mount+chock.outer[1]/2+dy,zz]));
    b.grid(inner?P.pewter:P.inox,rings[0].length,rings.length-1,(i,j)=>rings[j][i],{wrap:true,flip:inner});
    loops.push(rings);
  }
  for(const i of [0,-1])b.strip(P.inox,loops[0].at(i),loops[1].at(i),true,{flip:i===0});
  for(const s of [-1,1]){
    for(const d of [-1,1])stud(b,.655*s,.099,.12*d,.031);
    b.plate(P.bright,0,.099,.16*s,.835,.029,.018,.012,.004,3);
  }
}

function bitts(b){
  b.shadow(0,0,2.11,.98,.66,.004,.39);
  b.plate(P.tire,0,0,0,1.754,.626,.031,.211,.01);
  b.plate(P.pewter,0,.025,0,1.77,.64,.105,.215,.026);
  b.plate(P.gun,0,.128,0,1.424,.541,.021,.178,.008);
  for(const s of [-1,1]){
    const x=.447*s;
    for(const d of [-1,1])stud(b,s*.742,.13,.14*d,.028);
    b.turn(P.inox,x,0,[[.239,.14],[.244,.154],[.231,.17],[.181,.194],[.166,.228],[.166,.622],[.173,.657],[.211,.672],[.22,.684],[.225,.703],[.219,.735],[.198,.75]],32,true);
    b.hoop(P.cham,x,.21,0,.17,.008,28);
    b.cyl(P.gun,x,.748,0,.169,.006,28);
    b.cyl(P.pewter,x,.754,0,.143,.008,28);
    b.rod(P.inox,[x,.575,0],[x+s*.253,.62,0],.055,12,true);
    b.cyl(P.bright,x+s*.253,.551,0,.064,.138,12);
  }
}

function hatch(b){
  b.shadow(0,0,2.405,1.86,.51,.003,.31);
  b.plate(P.tire,0,0,0,2.09,1.55,.017,.238,.006);
  b.plate(P.inox,0,.012,0,2.08,1.54,.029,.228,.011);
  b.plate(P.black,0,.04,0,1.929,1.391,.005,.164);
  b.plate(P.pewter,0,.043,0,1.886,1.35,.012,.151,.005);
  b.plate(P.gun,0,.053,0,1.798,1.26,.006,.126);
  // Inlaid boards have individual planed crowns and a narrow caulk seam.
  for(let i=-5;i<=5;i++){
    const x=i*.158;
    b.plate(value(P.teak,1+.055*Math.cos(i*4.38)),x,.058,0,.154,Math.abs(i)===5?1.16:1.198,.011,.015,.004,2);
  }
  for(const x of [-.544,.544]){
    b.plate(P.tire,x,.067,-.413,.339,.222,.006,.064);
    b.plate(P.inox,x,.071,-.413,.311,.194,.009,.052,.004);
    b.plate(P.black,x,.079,-.413,.237,.124,.003,.041);
    b.tube(P.bright,path(14,t=>[x+.088*Math.cos(t*Math.PI),.084,-.392-.06*Math.sin(t*Math.PI)]),.011,7,false,true);
    b.plate(P.inox,x,.063,.607,.312,.245,.021,.038,.008,3);
    for(let j=-1;j<2;j++)
      b.rod(j===0?P.pewter:P.inox,[x+.101*j-.048,.087,.681],[x+.101*j+.048,.087,.681],.027,12,true);
  }
  for(const s of [-1,1]){
    for(const d of [-1,1])stud(b,.79*s,.04,.734*d,.013);
    for(const z of [-.44,0,.44])stud(b,1.004*s,.04,z,.013);
  }
}
function drain(b){
  b.shadow(0,0,1.48,.64,.42,.003,.25);
  b.plate(P.tire,0,0,0,1.305,.457,.009,.172);
  b.plate(P.inox,0,.008,0,1.296,.45,.015,.166,.007);
  b.plate(P.black,0,.022,0,1.158,.319,.002,.131);
  for(let i=-10;i<=10;i++){
    const dz=Math.max(0,Math.abs(i)-7)*.011;
    b.plate(P.pewter,.052*i,.023,0,.027,.332-dz*2,.009,.012,.003,2);
  }
  for(const s of [-1,1]) stud(b,.615*s,.022,0,.015);
}

const models={winch:capstan,chock:fairlead,bitts,hatch,drain};
const footprints={
  winch:[2*capstanRadius,2*capstanRadius],chock:[1.57,.48],bitts:[1.77,.64],
  hatch:[2.09,1.55],drain:[1.305,.457]
};
// Circumscribe oriented fittings with a chain of overlapping discs. A single
// bounding circle on long, low chocks would unnecessarily close a legal gap.
export function coverBox(list,x,z,w,d,yaw=0){
  const n=Math.ceil(w/(d*.66)),c=Math.cos(yaw),s=Math.sin(yaw),r=.5*Math.hypot(w/n,d);
  for(let i=0;i<n;i++){const u=((i+.5)/n-.5)*w; list.push({x:x+c*u,z:z-s*u,r});}
}
export function addCourse(root,mats,fittings,obstacles){
  for(const [kind,build] of Object.entries(models)){
    const transforms=[];
    for(const [type,x,z,yaw=0,k=1] of fittings){
      if(type!==kind)continue;
      transforms.push(pose(x,0,z,yaw,k));
      const [w,d]=footprints[kind];
      if(kind==='winch')obstacles.push({x,z,r:capstanRadius*k});
      else coverBox(obstacles,x,z,w*k,d*k,yaw);
    }
    if(transforms.length){
      const prototype=new Batch('Foredeck • '+kind,mats);
      build(prototype);prototype.finish(root,transforms);
    }
  }
}

export const glazing={left:24,right:47.72,sill:.38,head:3.642,z:252};

// The glass and its optical backing belong to the reflection pass. All these
// parts stop at the optical aperture. In particular there are no mullions
// across the field and the leading face is kept flush for the camera wipe.
export function windbreak(root,mats,obstacles){
  const b=new Batch('Laminated windscreen • fittings',mats);
  const {left,right,sill,head,z}=glazing, centre=(left+right)/2,w=right-left;
  const base=(style,y,h,over,fore,depth,r,bevel)=>{
    b.plate(style,centre,y,z+fore+depth/2,w+over*2,depth,h,r,bevel,7);
  };
  // Drainage channel and inset warm cove in the champagne sill.
  b.shadow(centre,z+.248,w+1.18,1.02,.7,.003,.42);
  base(P.tire,0,.035,.186,.005,.521,.184,.01);
  base(P.pewter,.032,.051,.193,.002,.528,.184,.012);
  base(P.inox,.081,.022,.167,.012,.501,.173,.008);
  base(P.obsidian,.099,.104,.154,.024,.46,.15,.01);
  base(value(P.lamp,.44),.118,.056,.149,.021,.449,.14,.009);
  base(P.linen,.137,.016,.148,.019,.449,.138,.004);
  base(P.pearl,.187,.096,.157,.006,.46,.145,.016);
  base(P.cham,.28,.056,.134,.003,.35,.132,.009);
  base(P.gun,.33,.028,.071,.008,.218,.067,.007);
  base(P.tire,.356,.024,.021,.001,.12,.035,.006);
  base(P.tire,head,.027,.036,.002,.111,.04,.004);
  base(P.cham,head+.025,.048,.083,.001,.155,.074,.014);
  base(P.inox,head+.071,.021,.088,.009,.151,.073,.009);
  base(P.bright,head+.091,.014,.07,.025,.115,.053,.005);
  coverBox(obstacles,centre,z+.266,w+.386,.532);
  // Recessed fasteners and pressure equalisation slots. Keep the forward
  // plane of the hardware fractionally aft of the reflective surface.
  const localBolt=(x,y,zz,r)=>{
    b.at(new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(x,y,zz),()=>stud(b,0,0,0,r));
  };
  for(let i=0;i<=10;i++){
    const x=mix(left+.315,right-.315,i/10);
    b.box(P.gun,x,.235,z+.008,.196,.048,.009);
    b.box(P.pewter,x,.241,z+.003,.167,.019,.004);
    localBolt(x-.117,.233,z+.011,.012);
    localBolt(x+.117,.233,z+.011,.012);
    b.plate(P.inox,x,.273,z+.338,.351,.188,.014,.031,.005,4);
    for(const sign of [-1,1])stud(b,x+sign*.121,.287,z+.375,.014);
  }
  for(const sign of [-1,1]){
    const x=sign>0?right:left,X=(u)=>x+sign*u;
    const post=(style,a,d,fore,depth,y0,y1,r)=>{
      b.plate(style,X(a+d/2),y0,z+fore+depth/2,d,depth,y1-y0,r,Math.min(.004,d*.06),6);
    };
    post(P.tire,0,.031,.001,.114,sill-.006,head+.017,.011);
    post(P.gun,.029,.022,.006,.152,.321,head+.044,.009);
    post(P.cham,.047,.062,.002,.189,.298,head+.067,.029);
    post(P.bright,.107,.032,.023,.163,.314,head+.044,.014);
    post(P.obsidian,.137,.026,.047,.146,.331,head+.031,.012);
    post(P.inox,.16,.031,.069,.156,.293,head+.018,.015);
    // A curved return takes load from the top cap to a bolted aft foot.
    const curve=t=>bezier([X(.096),head+.034,z+.119],[X(.146),head+.032,z+.785],
      [X(.132),1.397,z+.456],[X(.105),.244,z+1.165],t);
    const back=path(32,curve);
    b.tube(P.inox,back,k=>.057+.031*(k/32)**2,12,false,true);
    b.tube(P.cham,back.map(([xx,y,zz])=>[xx+.048*sign,y,zz+.024]),.015,7);
    const seam=back.map(([xx,y,zz])=>[xx-.027*sign,y,zz-.024]);
    const inset=seam.map(([xx,y,zz])=>[xx,y,z+.164+.02*(zz-z)]);
    b.strip(P.navy,seam,inset);
    for(const s of [-1,1])
      b.tube(P.pewter,back.map(([xx,y,zz])=>[xx+.035*sign*s,y,zz-.043]),.011,6);
    for(let i=0;i<6;i++){
      const yy=.533+i*.567;
      localBolt(X(.079),yy,z+.011,.0095);
      b.rod(P.gun,[X(.182),yy,z+.143],[X(.198),yy,z+.143],.023,14,true);
      b.rod(P.bright,[X(.194),yy,z+.143],[X(.201),yy,z+.143],.016,6,true);
    }
    b.plate(P.tire,X(-.027),0,z+.822,.468,1.155,.044,.165,.01);
    b.plate(P.pewter,X(-.027),.035,z+.822,.472,1.164,.094,.165,.018);
    b.plate(P.inox,X(.032),.125,z+.958,.318,.713,.159,.128,.043);
    b.plate(P.cham,X(.051),.283,z+1.046,.262,.467,.018,.12,.007);
    b.shadow(X(-.031),z+.839,.83,1.57,.65,.003,.333);
    for(const dz of [.71,1.018,1.242])stud(b,X(-.185),.129,z+dz,.023);
    coverBox(obstacles,X(-.027),z+.822,1.164,.472,Math.PI/2);
  }
  b.finish(root);
}
