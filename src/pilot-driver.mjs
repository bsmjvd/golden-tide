import * as T from 'three';
import {V,X,Z,D,TAU,sides,mix,clamp,smooth,path,spow} from './pilot-kit.mjs';
import {helmet} from './pilot-helmet.mjs';
import {neck} from './pilot-motion.mjs';
function gauntlet(p,m,s){
 p.blob(m.suitDark,[s*.009,0,-.022],[.036,.052,.029],24,14,.82);
 p.blob(m.suit,[s*.008,0,-.044],[.032,.041,.014],22,12,.71);
 p.box(m.band,[s*.008,.002,-.058],[.028,.018,.003],.001);
 for(let j=0;j<4;j++){
  const y=.032-j*.02,reach=[.034,.039,.038,.032][j];
  let a=[[s*.012,y,-.039],[s*reach,y,-.022],[s*reach,y,.007],[s*.022,y,.024],[s*.002,y,.027],[-s*.012,y,.015]];
  p.tube(m.suitDark,a,t=>.0105-.0018*t,14,9);
  p.tube(m.accent,a.slice(0,3).map(([x,y,z])=>[x+s*.0075,y,z-.004]),.0038,8,7);
  p.blob(m.rubber,[-s*.012,y,.014],[.009,.0085,.011],10,7)
 }
 p.tube(m.suit,[[s*.001,.014,-.032],[-s*.024,.02,-.018],[-s*.031,.031,.001],[-s*.016,.040,.012]],t=>.016-.005*t,16,10);
 p.blob(m.accent,[-s*.016,.040,.012],[.012,.011,.012],14,8)
}
function sleeve(p,m,joint,s,fore){
 const l=fore?.258:.278,b=joint(fore?'Glove cuff and forearm':'Shoulder and upper arm');
 const limb=p.bone(b);
 const width=t=>(fore?mix(.056,.04,t):mix(.073,.057,t))*(1+.028*Math.sin(32*t)+.046*Math.cos(49*t)*smooth(.6,1,t));
 const point=(v,u,r=0)=>{let a=TAU*u,d=width(v)+r;return [Math.cos(a)*d,Math.sin(a)*d*.91,l*v]};
 limb.grid(m.suit,22,28,(u,v)=>point(v,u),{wrap:true,uv:[8,7]});
 limb.blob(m.suitDark,[0,0,0],[width(0),width(0),width(0)],18,12);
 limb.blob(m.suit,[0,0,l],[width(1),width(1),width(1)*.72],18,10);
 const trim=u=>limb.seam(m.accent,t=>point(t,u,.0018),.0027,25);
 trim(s>0?.035:.535);trim(s>0?.103:.603);
 for(let [a,b,ink] of [[.78,.8,m.accent],[.81,.836,m.band],[.84,.97,m.suitDark]]){
  limb.grid(ink,28,6,(u,v)=>point(mix(a,b,v),u,.0016),{wrap:true});
 }
 return {b,l}
}
export function makeDriver({part:p,m,joint},controls){
 const hip=p.at([D,0,0]);const id=m.violet?1:0;
 const head=joint('Helmet • inertial response'),eye=V(),integrate=neck(id);helmet(p.bone(head),m);
 // Lower shell of the pelvis rests on the bucket insert. Form the aramid suit
 // around elliptical sections with a little extra volume at the ribcage.
 const torso=[[.264,.139,.068,-.094],[.318,.159,.091,-.113],[.41,.14,.096,-.149],[.52,.151,.113,-.185],[.648,.183,.118,-.227],[.711,.196,.109,-.254],[.763,.162,.081,-.28],[.791,.097,.07,-.285]];
 hip.grid(m.suit,36,torso.length-1,(u,v,i,j)=>{let [h,w,d,z]=torso[j];return [w*spow(Math.sin(TAU*u),.87),h,z+d*spow(Math.cos(TAU*u),.87)]},{wrap:true,uv:[19,17]});
 hip.blob(m.suitDark,[0,.284,-.077],[.161,.072,.136],24,16,.84);
 hip.tube(m.suitDark,[[0,.754,-.274],[0,.827,-.282],[0,.877,-.279]],.081,6,18);
 hip.seam(m.silver,[[0,.341,-.019],[0,.409,-.05],[0,.519,-.068],[0,.646,-.106],[0,.711,-.141],[0,.765,-.198]],.0023);
 hip.disk(m.steel,[0,.345,.005],.042,.017,28);hip.disk(m.red,[0,.345,.016],.026,.012,26);
 hip.box(m.silver,[0,.345,.024],[.048,.013,.004],.002);
 let arms=[];
 for(let s of sides){
  // Stitched webbing from the bulkhead, over both shoulders, to the rotary latch.
  const b=path([[s*.108,.745,-.407],[s*.12,.777,-.328],[s*.121,.778,-.233],[s*.115,.719,-.166],[s*.107,.648,-.112],[s*.091,.559,-.087],[s*.069,.456,-.042],[s*.025,.35,.003]]);
  hip.grid(m.belt,5,28,(u,v)=>b(v).add(V((u-.5)*.055,0,.003*Math.sin(Math.PI*u))),{uv:[1.7,19]});
  for(let a of sides)hip.stitch(m.edge,t=>b(t).add(V(a*.023,0,.0028)),44,.001);
  let q=b(.72);hip.at(q,[.24,0,-s*.23]).box(m.steel,[0,0,0],[.063,.044,.012],.004);
  hip.at(q,[.24,0,-s*.23]).box(m.belt,[0,0,.008],[.047,.03,.006],.002);
  hip.grid(m.belt,5,18,(u,v)=>[s*mix(.014,.18,v),.342-.041*v+.046*(u-.5),.005-.128*v*v],{uv:[1,6]});
  const thigh=[[s*.087,.287,-.084],[s*.099,.304,.041],[s*.107,.363,.219],[s*.105,.385,.374]];
  hip.tube(m.suit,thigh,t=>.078-.014*t,18,18);hip.tube(m.accent,thigh.map(([x,y,z])=>[x+s*.047,y+.052,z]),.0043,21,6);
  hip.blob(m.suitDark,[s*.105,.385,.375],[.066,.066,.076],20,15);
  hip.tube(m.suit,[[s*.105,.376,.376],[s*.093,.328,.525],[s*.092,.24,.713]],t=>.06-.024*t,14,14);
  const shoe=hip.at([s*.092,.227,.741],[.71,0,0]);
  shoe.blob(m.suitDark,[0,.037,.005],[.047,.115,.051],22,13,.87);shoe.box(m.rubber,[0,.046,.047],[.099,.177,.016],.008);
  shoe.box(m.accent,[0,.105,-.027],[.076,.012,.016],.005);
  const pedal=hip.at([s*.092,.286,.845],[.41,0,0]);
  pedal.box(m.gun,[0,.059,.023],[.026,.21,.019],.006);
  pedal.box(m.silver,[0,0,.001],[.081,.126,.017],.008);
  for(let j=-2;j<=2;j++)pedal.box(m.rubber,[0,j*.02,-.009],[.068,.009,.005],.002);
  const upper=sleeve(p,m,joint,s,false),lower=sleeve(p,m,joint,s,true);
  const shoulder=V(D+s*.168,.692,-.226);
  hip.blob(m.suit,[s*.166,.694,-.228],[.072,.074,.075],20,15);
  const offset=V(s*(controls.r-.005),0,-.053);
  gauntlet(p.bone(controls.wheel).at([s*(controls.r-.005),0,0]),m,s);
  arms.push({s,upper,lower,shoulder,offset});
 }
 function pose(o,a,b){
  const dir=V().subVectors(b,a);o.b.position.copy(a);
  o.b.scale.z=dir.length()/o.l;o.b.quaternion.setFromUnitVectors(Z,dir.normalize())
 }
 function update(car,state){
  let v=integrate(car,state);head.position.set(D+v.x,.954+v.y,-.266+v.z);
  head.rotation.set(v.nod,v.look,v.roll,'YXZ');eye.set(.003,.025,.188).applyQuaternion(head.quaternion).add(head.position);
  for(const {s,upper,lower,shoulder,offset} of arms){
   const wrist=offset.clone().applyQuaternion(controls.wheel.quaternion).add(controls.center);
   let dir=wrist.clone().sub(shoulder),d=dir.length();dir.normalize();
   const bend=V(s*.31,-.95,-.11);bend.addScaledVector(dir,-dir.dot(bend)).normalize();
   const proj=(d*d+upper.l**2-lower.l**2)/(2*d);
   const elbow=shoulder.clone().addScaledVector(dir,proj).addScaledVector(bend,Math.sqrt(Math.max(0,upper.l**2-proj**2)));
   pose(upper,shoulder,elbow);pose(lower,elbow,wrist)
  }
 }
 return {eye,update}
}