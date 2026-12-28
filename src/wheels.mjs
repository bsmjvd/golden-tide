import * as T from 'three';
import {PI,TAU,sin,cos,V,mix,clamp,ease,interp,curve,mesh,group,line,oval,cylinder,torus,metal,lacquer,lit,patch,surface,round,batch,canvasTex,rng} from './geo.mjs';
import {SPEC} from './sim.mjs';
import parts from './machined.json';
import {wheelClass} from './shutter.mjs';
const partCache={};
function machined(name){
 if(partCache[name])return partCache[name].clone();
 const part=parts[name],bytes=Uint8Array.from(atob(part.data),c=>c.charCodeAt(0)).buffer;
 const g=new T.BufferGeometry(),n=part.n*3;
 g.setAttribute('position',new T.BufferAttribute(Float32Array.from(new Int16Array(bytes,0,n),x=>x/1e5),3));
 g.setAttribute('normal',new T.BufferAttribute(Float32Array.from(new Int16Array(bytes,n*2,n),x=>x/32766),3));
 g.setIndex(new T.BufferAttribute(new Uint16Array(bytes,n*4),1));
 g.rotateZ(-PI/2);partCache[name]=g;return g.clone()
}
function tyreMap(index,axle){
 const seed=rng(357+index);
 return canvasTex(3072,768,(c,w,h)=>{
  c.fillStyle='#777';c.fillRect(0,0,w,h);
  const streak=(x,y,a,b,t,color)=>{c.strokeStyle=color;c.lineWidth=t;c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()};
  for(let k=0;k<48000;k++){let x=seed()*w,y=seed()*h;streak(x,y,x+seed()*12,y+.7*seed(),seed()*2,seed()>.5?'#90909055':'#49494955')}
  for(let y of [17,45,128,133,148,154,180,214,551,592,624,638,642,658,721,750]){
   streak(0,y,w,y,2.8,'#424242');streak(0,y+2,w,y+2,1.2,'#acacac')
  }
  for(let i=0;i<w+50;i+=48){
   for(let s of [-1,1]){
    let y=s<0?258:510;
    let f=s<0?1:-1;
    c.beginPath();c.moveTo(i-31,y+40*f);c.bezierCurveTo(i-8,y-16*f,i+7,y-8*f,i+11,y-62*f);c.lineWidth=6;c.strokeStyle='#232323';c.stroke();
    c.beginPath();c.moveTo(i+9,y-12*f);c.lineTo(i+38,y-54*f);c.lineWidth=3;c.strokeStyle='#444';c.stroke();
    streak(i+1,384+f*17,i+24,384+f*68,3,'#363636');
   }
  }
  for(let y of [261,331,437,507]){
   streak(0,y,w,y,14,'#111');streak(0,y+7,w,y+7,2,'#9c9c9c')
  }
  c.save();c.textBaseline='middle';c.textAlign='center';
  for(let i=0;i<2;i++){
   c.save();if(i===1){c.translate(w,h);c.rotate(PI)}
   c.font='italic 850 57px Arial';c.fillStyle='#acacac';c.strokeStyle='#3c3c3c';c.lineWidth=4;
   const a=index?'P ZERO   CORSA':'PILOT SPORT   CUP 2';
   c.strokeText(a,460,89);c.fillText(a,460,89);
   c.font='bold 41px Arial';c.fillText(axle?'345/30 ZR 21   (111Y)':'275/30 ZR 20   (97Y)',1520,84);
   c.font='bold italic 54px Arial';c.fillText(index?'P I R E L L I':'M I C H E L I N',2454,86);
   c.font='bold 19px Arial';c.fillText('RADIAL   •   TUBELESS    /    OUTSIDE',998,87);
   for(let j=0;j<130;j++)streak(j*24,159,j*24+13,180,3,'#565656');
   for(let j=0;j<28;j++){let x=j*112;c.fillRect(x,35,7,3)}
   c.restore()
  }
  c.restore()
 },true,true)
}
function axisRing(parent,m,profile,steps=112){
 const g=surface(steps,profile.length-1,(u,v,i,j)=>{let [x,r]=profile[j];return [x,r*cos(u*TAU),r*sin(u*TAU)]},false,true);
 return mesh(parent,g,m)
}
function tyreGeometry(R,H,rim){
 const p=[
  [-H*.84,rim-.013],[-H*.91,rim+.004],[-H*.964,rim+.019],[-H*.998,rim+.034],[-H*1.004,R-.045],[-H*.99,R-.029],[-H*.965,R-.018],[-H*.914,R-.009],[-H*.826,R-.003],[-H*.76,R-.001]
 ];
 for(let k=0;k<4;k++){
  const s=(-.573+k*.382)*H;
  p.push([s-.012,R],[s-.0055,R-.0008],[s-.004,R-.0048],[s+.003,R-.0053],[s+.006,R-.001],[s+.009,R]);
 }
 p.push([H*.76,R-.001],[H*.826,R-.003],[H*.914,R-.009],[H*.965,R-.018],[H*.99,R-.029],[H*1.004,R-.045],[H*.998,rim+.034],[H*.964,rim+.019],[H*.91,rim+.004],[H*.84,rim-.013]);
 const g=surface(160,p.length-1,(u,v,i,j)=>{
  const [x,r]=p[j];return [x,r*cos(TAU*u),r*sin(TAU*u)]
 },false,true);
 let a=g.attributes.uv;
 for(let j=0;j<p.length;j++)for(let i=0;i<=160;i++){
  let v=j<10?j/10*.30:j>=34?.70+(j-34)/9*.30:.3+.4*(p[j][0]/H+.76)/1.52;
  a.setXY(j*161+i,i/160,v)
 }
 return g
}
function spoke(root,paint,edge,base,twist,branch,H,rim,U){
 const t=branch;
 const at=(u,v,front=0)=>{
  const r=mix(.046,rim-.005,u),wa=U?.024-.014*Math.sin(u*PI)*.42-.004*u:.018-.0075*u;
  const a=base+twist*(u-.13)+t*(U?.085:.17)*ease(.22,.94,u)+wa/r*v;
  let xx=H*(.79+.118*Math.sin(u*PI*.93))+.006*v-.022*ease(.74,1,u)+front;
  if(U)xx+=.012*sin(PI*u);
  return [xx,r*cos(a),r*sin(a)]
 };
 patch(root,paint,22,12,(u,v)=>{
  let a=TAU*v,q=Math.sign(cos(a))*Math.pow(Math.abs(cos(a)),.55),d=Math.sign(sin(a))*Math.pow(Math.abs(sin(a)),.50);
  return at(u,q,.014*d-.01)
 },false,false,true);
 patch(root,edge,22,3,(u,v)=>at(u,mix(-.71,-.25,v),.00425));
 if(U)line(root,edge,Array.from({length:17},(_,j)=>at(j/16,.62,.0028)),.0013,22,5);
}
function buildRim(rot,cal,ci,ax,H,R,rim){
 const U=ci===1,polish=metal(U?0xc5b095:0xa8a9a9,.95,.19),graphite=metal(0x282a30,.79,.27),brushed=metal(U?0x75685c:0x484b51,.94,.28),cfn=metal(0x17191e,.49,.34),titanium=metal(U?0xedbd74:0xe3c284,.96,.21),screw=metal(0x9a9487,.9,.24);
 const rotor=metal(0x59575a,.77,.345),shadow=metal(0x0a0c0e,.17,.54);
 const p=U?brushed:graphite;
 axisRing(rot,cfn,[[-H*.89,rim+.003],[-H*.91,rim-.004],[-H*.89,rim-.012],[-H*.7,rim-.022],[H*.49,rim-.022],[H*.71,rim-.018],[H*.86,rim-.012],[H*.93,rim-.005],[H*.933,rim+.003],[H*.89,rim+.006]]);
 axisRing(rot,polish,[[H*.84,rim-.016],[H*.91,rim-.01],[H*.948,rim-.004],[H*.947,rim+.002],[H*.91,rim+.005]]);
 torus(rot,U?titanium:brushed,[H*.932,0,0],rim-.009,.0018,'x',112);
 torus(rot,graphite,[H*.89,0,0],rim+.007,.0035,'x',128);
 const rotorX=H*.24;
 const disc=mesh(rot,machined('rotor'),rotor,[rotorX,0,0]);disc.scale.set(1,ax?.952:1,ax?.952:1);
 for(let i=0;i<11;i++)torus(rot,i%2?graphite:brushed,[rotorX+.0152,0,0],(.128+i*.0058)*(ax?.952:1),.00025,'x',96,3);
 cylinder(rot,graphite,[rotorX+.008,0,0],.108,.041,'x',64);
 cylinder(rot,cfn,[rotorX+.028,0,0],.090,.014,'x',64);
 torus(rot,brushed,[rotorX+.036,0,0],.083,.0032,'x',64);
 for(let i=0;i<10;i++){
  const a=TAU*i/10,y=cos(a)*.108,z=sin(a)*.108;
  cylinder(rot,screw,[rotorX+.019,y,z],.007,.009,'x',8);
  cylinder(rot,shadow,[rotorX+.024,y,z],.003,.002,'x',6);
  cylinder(rot,shadow,[rotorX+.035,.073*cos(a+.22),.073*sin(a+.22)],.009,.0017,'x',16)
 }
 const n=U?7:5;
 for(let i=0;i<n;i++){
  let a=i*TAU/n+(U?.11:0);
  for(let s of [-1,1])spoke(rot,p,U?polish:brushed,a,U?.265:.074,s,H,rim,U);
  if(U){
   let pts=Array.from({length:11},(_,j)=>{let b=a+.22+mix(-.11,.116,j/10);return [H*.798,(rim-.036)*cos(b),(rim-.036)*sin(b)]});
   line(rot,p,pts,.006,14,6);
  }
 }
 // Hub, safety ring and valve rotate with the rotor, never the caliper.
 cylinder(rot,p,[H*.71,0,0],.062,.045,'x',56);
 cylinder(rot,cfn,[H*.815,0,0],.053,.014,'x',56);
 torus(rot,polish,[H*.86,0,0],.053,.002,'x');
 mesh(rot,machined('centrelock'),titanium,[H*.854,0,0]);
 cylinder(rot,shadow,[H*.87+.009,0,0],.0206,.012,'x',48);
 cylinder(rot,polish,[H*.87+.015,0,0],.014,.002,'x',32);
 cylinder(rot,cfn,[H*.87+.016,0,0],.0125,.0017,'x',32);
 for(let j=-1;j<=1;j++)round(rot,titanium,[H*.87+.0177,.004*j,0],[.001,.0016,.017-.003*Math.abs(j)],.00045,null,1);
 const v=group(rot);v.rotation.x=.32;cylinder(v,shadow,[H*.67,rim-.03,0],.0055,.034,'y',12);cylinder(v,polish,[H*.67,rim-.047,0],.006,.008,'y',8);
 const color=lacquer(U?0xc18956:0xffb312,.7,.27,.64), dark=metal(U?0x392544:0x34251b,.6,.29);
 const carrier=group(cal);carrier.rotation.x=ax?1.15:-1.37;
 let radius=ax?.181:.19;
 const saddle=(mat,size,dx,r0,rw,offset=0)=>{
  patch(carrier,mat,28,20,(u,v)=>{
   let a=(u-.5)*size+offset, end=Math.pow(Math.min(1,(1-Math.pow((u-.5)*2,8))*2.4),.3);
   let s=TAU*v,rad=r0+rw*Math.sign(cos(s))*Math.pow(Math.abs(cos(s)),.43)*end;
   return [rotorX+dx+.024*Math.sign(sin(s))*Math.pow(Math.abs(sin(s)),.53)*end,rad*cos(a),rad*sin(a)]
  },false,false,true)
 };
 saddle(dark,1.04,.017,radius-.021,.036);
 saddle(color,.98,.031,radius-.019,.035);
 for(let j of [-1,0,1]){
  let a=j*.308;
  cylinder(carrier,color,[rotorX+.042,(radius-.012)*cos(a),(radius-.012)*sin(a)],.023,.029,'x',24);
  cylinder(carrier,dark,[rotorX+.058,(radius-.006)*cos(a),(radius-.006)*sin(a)],.006,.003,'x',6)
 }
 for(let i=-1;i<=1;i++)round(carrier,dark,[rotorX+.058,radius-.03+i*.004,0],[.0018,.0016,.062-Math.abs(i)*.006],.00045,null,1);
 for(let s of [-1,1])cylinder(carrier,screw,[rotorX+.058,radius-.051,s*.061],.007,.007,'x',6);
}
function rubber(map,R){
 const mat=metal(0x515256,.035,.61,{map,bumpMap:map,bumpScale:.0011});
 const u={value:R};
 mat.onBeforeCompile=sh=>{
  sh.uniforms.uTyreHeight=u;
  sh.vertexShader='uniform float uTyreHeight;\n'+sh.vertexShader.replace('#include <begin_vertex>',`
   vec3 transformed=position;
   vec3 localUp=vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
   float y=dot(transformed,localUp);
   float push=max(0.,-uTyreHeight-y);
   transformed+=localUp*push;
   transformed.x+=.004*sign(position.x)*smoothstep(.0,.017,push);
  `)
 };
 mat.customProgramCacheKey=()=> 'wet-tread-v1';
 mat.userData.load=u;
 return mat
}
export function makeWheels(root,index){
 const sp=SPEC[index],all=[],rotors=[];
 const assembly=group(root,'Independent running gear');
 for(let ax=0;ax<2;ax++){
  const W=sp.tread[ax],radius=sp.radius[ax],rim=(ax?.273:.259)+(index?.002:0);
  const R=radius+sp.mass*9.81*(.5+(ax?-1:1)*sp.cgZ/sp.wheelbase)*.5/sp.tyreK[ax];
  const tyre=tyreGeometry(R,W/2,rim),map=tyreMap(index,ax);
  const staticProto=group(),spinProto=group();
  buildRim(spinProto,staticProto,index,ax,W/2,R,rim);
  for(let part of batch(staticProto,{shadows:false})){part.material=part.material.clone();wheelClass(part.material,true)}
  for(let part of batch(spinProto,{shadows:false}))wheelClass(part.material);
  for(let side of [-1,1]){
   const upright=group(assembly,'Upright'),spinning=spinProto.clone(),caliper=staticProto.clone();
   upright.add(spinning,caliper);upright.scale.x=side;
   const m=rubber(map,R),tire=mesh(spinning,tyre,m);wheelClass(m);tire.castShadow=true;
   const local=[side*sp.track[ax]*.5,radius,sp.wheelbase*(.5-ax)];
   upright.position.set(...local);
   all.push({upright,spinning,m,ax,side,R,radius,local});
   rotors.push(spinning)
  }
 }
 function update(state,parked=false){
  const car=state.cars?.[index];
  for(let i=0;i<4;i++){
   const {upright,spinning,m,R,radius,local}=all[i],w=car?.wheels?.[i];
   if(!w||parked){upright.position.set(...local);upright.rotation.y=0;spinning.rotation.x=0;m.userData.load.value=radius;continue}
   upright.position.set(w.x,w.y,w.z);
   upright.rotation.set(0,car.yaw+w.steer,car.roll*.12,'YXZ');
   spinning.rotation.x=w.spin%TAU;
   m.userData.load.value=R-clamp(w.deflection,0,.043);
   spinning.userData.angularRate=w.omega;
  }
 }
 return {assembly,all,rotors,update}
}