import * as T from 'three';
import {PI,TAU,sin,cos,V,mix,clamp,ease,interp,curve,mesh,group,line,oval,cylinder,torus,metal,lacquer,lit,patch,surface,round,batch,canvasTex,loft} from './geo.mjs';
import {SPEC} from './sim.mjs';
import {carMaterials} from './lacquer.mjs';
import {makeCockpit} from './cockpit.mjs';
import {makeWheels} from './wheels.mjs';
import {makeFascias} from './facets.mjs';
import {underbody} from './floor.mjs';
// Stations: plan half-beam, crown, inner shoulder, wheel haunch, belt-break height.
// The nose & trailing edge sweep back in plan, independently of height.
const profiles=[
 [[-2.33,.904,.666,.663,.63,.528],[-2.262,.963,.741,.724,.701,.596],[-2.1,.991,.782,.772,.762,.654],
 [-1.866,1.012,.781,.778,.797,.7],[-1.56,1.019,.765,.771,.84,.77],[-1.35,1.02,.769,.779,.866,.812],
 [-1.11,1.014,.76,.773,.837,.765],[-.853,.988,.74,.761,.78,.687],[-.64,.946,.721,.748,.739,.643],
 [-.31,.907,.697,.727,.707,.601],[.08,.886,.677,.706,.682,.575],[.51,.894,.664,.691,.686,.596],
 [.77,.936,.647,.682,.715,.622],[1.04,.989,.626,.661,.77,.678],[1.26,1.011,.581,.628,.816,.774],
 [1.401,1.017,.544,.598,.828,.783],[1.594,1.013,.51,.562,.792,.719],[1.805,1.001,.489,.522,.731,.628],
 [2.015,.983,.46,.496,.655,.541],[2.193,.952,.426,.446,.557,.455],[2.286,.926,.398,.416,.493,.404],
 [2.33,.89,.351,.37,.446,.359]],
 [[-2.305,.884,.646,.667,.685,.57],[-2.216,.956,.734,.758,.77,.631],[-2.02,1.004,.757,.796,.809,.678],
 [-1.84,1.016,.741,.783,.826,.721],[-1.56,1.022,.747,.752,.882,.79],[-1.39,1.023,.751,.755,.898,.82],
 [-1.14,1.016,.746,.754,.853,.763],[-.89,.974,.742,.758,.773,.667],[-.716,.924,.731,.747,.728,.62],
 [-.46,.891,.719,.73,.695,.556],[-.121,.877,.694,.703,.662,.526],[.257,.878,.676,.692,.658,.538],
 [.623,.9,.651,.686,.69,.581],[.871,.948,.641,.681,.748,.639],[1.055,.982,.628,.674,.797,.708],
 [1.288,1.006,.598,.642,.842,.774],[1.40,1.011,.578,.613,.855,.791],[1.60,1.004,.55,.569,.818,.742],
 [1.84,.993,.538,.526,.735,.65],[2.02,.969,.508,.491,.675,.57],[2.19,.932,.461,.437,.59,.47],
 [2.27,.9,.411,.395,.515,.381],[2.305,.873,.344,.354,.428,.314]]
];
const sq=x=>x*x, bell=(x,w)=>Math.exp(-sq(x/w));
const sideSigns=[-1,1];
const points=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
function add(a,x,y,z){return [a[0]+x,a[1]+y,a[2]+z]}
function shell(part,m,id){
 const U=!!id,sp=SPEC[id],L=sp.length*.5,ax=sp.wheelbase*.5, profile=profiles[id];
 const width=z=>curve(profile,z,1);
 const front=z=>ease(1.814,L,z),rear=z=>ease(-1.844,-L,z);
 const plan=(z,q)=>z-front(z)*(.074*q*q+(U?.218:.205)*q**4)+rear(z)*(.047*q*q+.118*q**5);
 function height(z,q) {
  const a=curve(profile,z,2),b=curve(profile,z,3),c=curve(profile,z,4),d=curve(profile,z,5);
  let y=curve([[0,a],[.23,a+(b-a)*.25],[.445,b],[.545,b+(c-b)*(U?.09:.19)],[.705,mix(b,c,U?.81:.75)],[.811,c],[.89,c-.11*(c-d)],[.963,c-.46*(c-d)],[1,d]],q);
  if(z>.65){
   let ridge=bell(z-1.69,.712);
   y+=ridge*((U?.025:.012)*bell(q,.081)-.019*bell(q-(U?.47:.48),.069)+.009*bell(q-.632,.027));
   if(!U)y-=.028*bell(z-1.434,.323)*bell(q,.344)
  }
  if(z<-.8)y-=.026*bell(z+1.46,.52)*bell(q-.55,.097);
  return y
 }
 function top(z,q,offset=0){let a=Math.abs(q);return [q*width(z),height(z,a)+offset,plan(z,a)]}
 function belt(z,side,v=0,off=0){
  let h=height(z,1),y=mix(h,.159,v);
  const doors=ease(-1.012,-.675,z)*(1-ease(.583,1.04,z));
  const w=width(z)+.008*sin(PI*v)-.018*v*v-doors*(.031*sin(PI*v)+.041*bell(z+.54,.419)*bell(v-.562,.287));
  return [side*(w+off),y,plan(z,1)]
 }
 const sizes=[sp.radius[0]+.055,sp.radius[1]+.05];
 const xf=U?.783:.787,xb=U?.734:.745;
 const wind=(u,v)=>{
  const k=Math.abs(u),a=mix(xf,U?.537:.582,v)+.024*sin(v*PI);
  let z=mix(1.015-(U?.361:.407)*k**2.62,(U?.052:.086)-k*k*.122,v)+sin(PI*v)*.051;
  const bot=height(z,k*xf/width(z));
  const y=mix(bot+(U?.001:.003),1.161-(U?.048:.042)*k*k,v)+.041*sin(PI*v);
  return [a*u,y,z]
 };
 const back=(u,v)=>{
  const k=Math.abs(u),a=mix(xb,U?.506:.556,v)+.019*sin(PI*v);
  const z=mix(-1.212+k*k*.466,-.657+.026*k*k,v)-.025*sin(PI*v);
  const y=mix(height(z,k*xb/width(z)),1.143-k*k*.054,v)+.039*sin(PI*v);
  return [u*a,y,z]
 };
 const topLine=(s,u,v)=>{
  let a=back(s,u),b=wind(s,u);
  let xyz=a.map((x,i)=>mix(x,b[i],v));
  xyz[0]+=s*(.016+.015*u)*sin(PI*v);
  xyz[1]+=(.009+.039*u)*sin(PI*v);
  return xyz
 };
 const can=(u,v)=>{
  const z0=back(u,1),z1=wind(u,1);
  return [mix(z0[0],z1[0],v)+.031*u*sin(v*PI),mix(z0[1],z1[1],v)+(.046-.003*u*u)*sin(PI*v),mix(z0[2],z1[2],v)]
 };
 // Deck of the rear clamshell & bonnet terminate on the base of the glazing.
 for(let s of sideSigns){
  for(let isFront of [false,true]){
   let end=isFront?L:-L;
   let edge=isFront?wind:back;
   let z0=edge(1,0)[2],inner=isFront?xf:xb;
   patch(part,m.paint,70,84,(u,v)=>{
    const z=mix(edge(u,0)[2],end,v),x=mix(u*inner/width(edge(u,0)[2]),u*inner/width(z0),v);
    return top(z,s*x)
   });
   patch(part,m.paint,25,84,(u,v)=>{
    const z=mix(z0,end,v);return top(z,s*mix(inner/width(z0),1,u))
   })
  }
  patch(part,m.paint,20,82,(u,v)=>{
   const b=topLine(s,0,v),z=b[2],p=top(z,s*mix(Math.abs(b[0])/width(z),1,u));
   p[1]+=((b[1]-height(z,Math.abs(b[0])/width(z)))*(1-u)**2);return p
  });
  line(part,m.gap,points(48,u=>add(topLine(s,0,u),s*.002,.004,0)),.006,60);
  // The vertical faces end on a true elliptical opening. The 3D return carries
  // a rolled edge, a flange and a separate black inner arch.
  for(let [a,b] of [[-L,-ax-sizes[1]],[-ax+sizes[1],ax-sizes[0]],[ax+sizes[0],L]]){
   patch(part,m.paint,84,24,(u,v)=>belt(mix(a,b,u),s,v))
  }
  for(let j of [0,1]){
   const A=j?-ax:ax,B=sizes[j],R=sp.radius[j];
   const crown=t=>[A+B*cos(t*PI),R+B*sin(t*PI)];
   const arc=(t,offset=0,rad=0)=>{
    let [z,y]=crown(t);z+=rad*cos(t*PI);y+=rad*sin(t*PI);
    let p=belt(z,s,(height(z,1)-y)/(height(z,1)-.159),offset);p[1]=y;
    return p
   };
   patch(part,m.paint,96,12,(u,v)=>{
     let [z,y]=crown(u);return belt(z,s,v*(height(z,1)-y)/(height(z,1)-.159))
   });
   patch(part,m.paint,96,8,(u,v)=>arc(u,.004+.006*sin(PI*v)-.013*v,ease(0,.7,v)*.02-.005));
   patch(part,m.liner,96,5,(u,v)=>arc(u,-.004-v*.392,-.005+v*.005));
   line(part,m.gap,points(67,u=>arc(u,-.001,-.002)),.0051,83,7);
   for(let k of [-1,1]){
    let z=A+B*k;const p=t=>belt(z,s,(height(z,1)-mix(.158,R,t))/(height(z,1)-.159));
    patch(part,m.liner,10,5,(u,v)=>add(p(u),-s*.37*v,0,0));line(part,m.paint,points(12,p),.006,14,7)
   }
   patch(part,m.liner,80,3,(u,v)=>[s*.611,mix(.145,R+B*sin(PI*u),v),A+B*cos(PI*u)]);
  }
  // Rocker panels, undercuts and a continuous exposed carbon sill.
  let zLo=-ax+sizes[1],zHi=ax-sizes[0];
  patch(part,m.cf,60,7,(u,v)=>{
   const z=mix(zLo,zHi,u),b=belt(z,s,1);
   return interp([[s*.67,.127,z],[b[0],.126,z],[s*(Math.abs(b[0])+.048),.149,z],[b[0]+s*.012,.186,z],[b[0]-s*.034,.205,z],[s*.67,.166,z]],v)
  });
  line(part,U?m.trim:m.paint,points(42,t=>{let z=mix(zLo,zHi,t),b=belt(z,s,1);return [b[0]+s*.039,.156,z]}),.0048,52);
  const lineOf=(fn,mat=m.gap,r=.0027)=>line(part,mat,points(64,t=>{const [z,v,off]=fn(t);return belt(z,s,v,off??.002)}),r,82);
  const door=t=>interp(U?[[.548,.004],[.62,.127],[.646,.45],[.607,.706],[.467,.875],[-.061,.925],[-.465,.856],[-.62,.741],[-.66,.531],[-.585,.23],[-.483,.002]]:
    [[.628,.001],[.66,.134],[.71,.45],[.618,.74],[.435,.858],[.067,.864],[-.216,.752],[-.35,.56],[-.42,.252],[-.435,.002]],t);
  lineOf(door);
  const vent=(u,v,b=0)=>{
   const t=U?[[-.843,.297,-.279,.475],[-.92,.432,-.178,.616],[-.91,.683,-.136,.737],[-.832,.83,-.157,.793]]:[[-.841,.126,-.388,.381],[-.918,.184,-.29,.471],[-.929,.515,-.193,.694],[-.88,.794,-.127,.856],[-.803,.892,-.277,.889]];
   const [a,q,z,h]=interp(t,v);let x=mix(a,z,u),y=mix(q,h,u);
   return belt(x,s,y,.004+b+.035*(1-u)**2)
  };
  patch(part,m.cavity,32,16,(u,v)=>vent(u,v));
  for(let k of [0,1])line(part,m.cf,points(21,t=>vent(t,k,.004)),U?.009:.016,38);
  for(let k of [0,1])line(part,m.cf,points(19,t=>vent(k,t,.004)),.012,24);
  for(let k=0;k<7;k++)line(part,m.dark,points(8,t=>vent(.03+k*.058,t,.006)),.00225,13,5);
  line(part,m.paint,points(32,t=>vent(t,1,.022)),.019,41,9);
  line(part,m.cf,points(32,t=>vent(t,.8,.017)),.009,41);
  if(U){
   let q=belt(-.31,s,.21,.009);oval(part,m.dark,q,[.023,.028,.094]);oval(part,m.polished,add(q,s*.015,.004,0),[.012,.014,.072]);
   lineOf(t=>[mix(-.82,.84,t),.718+.122*sin(PI*t),.023],m.trim,.004)
  }else{
   for(let k=0;k<3;k++)lineOf(t=>[mix(.87,.62,t)-k*.012,.21+.10*k+.058*t,.008],m.cf,.015)
  }
 }
 // Floor and bulkheads close the underside while leaving the four wells open.
 underbody(part,m,U);
 round(part,m.black,[0,.267,0],[1.535,.142,1.782],.05,null,2);
 round(part,m.liner,[0,.397,.856],[1.544,.44,.14],.035);
 round(part,m.liner,[0,.478,-.717],[1.533,.591,.125],.054);
 return {U,sp,L,ax,wind,back,can,topLine,width,height,top,plan,belt}
}
function glasshouse(p,m,car){
 const {U,wind,back,can,topLine,top}=car;
 patch(p,m.glass,72,38,(u,v)=>wind(u*2-1,v));
 patch(p,m.lightGlass,60,26,(u,v)=>back(u*2-1,v));
 patch(p,U?m.paint:m.cf,56,32,(u,v)=>can(u*2-1,v));
 for(let end of [0,1]){
  const b=end?wind:back;
  line(p,m.gap,points(48,u=>b(u*2-1,0)),.009,60);
  line(p,m.cf,points(48,u=>b(u*2-1,1)),.021,60);
  line(p,U?m.trim:m.paint,points(46,u=>add(b(u*2-1,1),0,.014,0)),.009,60);
  patch(p,m.cf,48,4,(u,v)=>add(b(u*2-1,v*.07),0,.001,(end?1:-1)*.002))
 }
 for(let s of sideSigns){
  const side=(u,v)=>topLine(s,v,u);
  patch(p,m.glass,44,24,side);
  for(let end of [0,1]){
   const edge=t=>side(end,t);
   line(p,m.cf,points(28,edge),end?.023:.035,36,10);
   line(p,m.paint,points(29,t=>add(edge(t),s*.013,0,end?.002:0)),end?(U?.014:.011):.022,42);
   if(U)line(p,m.trim,points(30,t=>add(edge(t),s*.026,.005,.005)),.002,36)
  }
  line(p,m.cf,points(30,t=>side(t,1)),.023,46,8);
  line(p,m.paint,points(32,t=>add(side(t,1),s*.006,.008,0)),.02,43);
  line(p,m.cf,points(24,t=>side(.193+.075*t,t)),.009,28,7);
  patch(p,m.cf,18,32,(u,v)=>side(u*.192+.074*v,v));
  // Hollow aerodynamic buttresses flow aft into the rear quarters.
  const butt=(t,v)=>{let x=interp([back(s,.988),[s*.606,1.05,-.805],[s*.723,.916,-1.086],top(-1.518,s*.779,.018),top(-1.97,s*.804,.01)],t);
   return [x[0]+s*(.052+.018*sin(PI*t))*cos(v*TAU),x[1]+.025*sin(v*TAU),x[2]]
  };
  patch(p,m.paint,48,16,butt,false,false,true);
  patch(p,m.cf,38,12,(u,v)=>{const x=butt(u,.68);return x.map((e,i)=>mix(e,top(mix(-.731,-1.963,u),s*.7)[i],v))});
  // Mirror stems and split, teardrop-shaped painted housings.
  const x0=topLine(s,.093,.854);
  const center=[s*1.067,U?.934:.897,.423];
  line(p,U?m.trim:m.cf,[x0,add(x0,s*.046,.013,.016),[s*.94,U?.865:.825,.437],[s*1.019,center[1]-.016,.409]],U?.012:.018,33,9);
  line(p,m.cf,[add(x0,0,-.018,-.037),[s*.899,.775,.362],[s*1.004,center[1]-.026,.37]],.009,28);
  oval(p,m.cf,center,[.105,.053,.104],[0,s*.37,0],36);
  oval(p,m.paint,add(center,0,.013,.011),[.106,.05,.098],[0,s*.37,0],36);
  oval(p,m.gap,add(center,-s*.023,.002,-.07),[.096,.049,.023],[0,s*.29,0]);
  oval(p,m.polished,add(center,-s*.026,.003,-.082),[.085,.039,.018],[0,s*.29,0]);
  if(!U){
   line(p,m.cf,points(34,t=>add(can(s*.744,t),0,.003,0)),.004,44)
  }
 }
 // Raised roof intake, divided rear louvres and a single cowl wiper.
 const spine=U?.056:.147;
 patch(p,m.cf,22,64,(u,v)=>{const z=mix(.073,-1.571,v),f=ease(.0,.15,v)*(1-ease(.67,1,v)),h=curve([[-1.571,.771],[-1.1,.872],[-.735,1.113],[-.57,1.167],[-.24,1.192],[.073,1.16]],z);
  return [(u*2-1)*(spine+.055*v),h+.049*f*sin(PI*u)+.009,z]});
 if(!U){
  oval(p,m.cf,[0,1.18,-.382],[.156,.052,.261]);oval(p,m.cavity,[0,1.184,-.167],[.125,.041,.052])
 }else line(p,m.trim,points(34,u=>add(can(0,u),0,.009,0)),.006,36);
 const wiper=t=>add(wind(mix(-.625,.49,t),.047+.058*t),0,.009,.011);
 line(p,m.liner,points(32,wiper),.0054,48);
 line(p,m.gap,[wind(.327,0),add(wind(.197,.07),0,.021,.011),wiper(.548)],.0064,26);
}
export function makeCar(root,index){
 const body=group(root,index?'Utopia • violet':'Jesko • gold'),staticPart=group(body,'Body in white'),m=carMaterials(index);
 const profile=shell(staticPart,m,index);
 glasshouse(staticPart,m,profile);makeFascias(staticPart,m,profile);
 const panels=batch(staticPart);
 for(let o of panels)if(o.material.transparent)o.renderOrder=.72;
 const cab=makeCockpit(body,index),gear=makeWheels(root,index);
 function update(s){
  let c=s.cars[index];body.position.set(c.x,c.y,c.z);body.rotation.set(-c.pitch,c.yaw,c.roll,'YXZ');
  gear.update(s);m.update(s);cab.update(s)
 }
 return {body,gear,update,cab,m,index}
}