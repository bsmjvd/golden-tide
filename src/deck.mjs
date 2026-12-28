import * as T from 'three';
import {V,PI,TAU,mix,clamp,group,mesh,patch,surface,sin,cos,batch,metal,lit,round,line,cylinder,torus} from './geo.mjs';
import {edge,lipRadius,edgeHeight,ramp,HATCH} from './sim.mjs';
import {planar} from './reflection.mjs';
import {skyCode} from './sky.mjs';
import woodUrl from './teak.jpg';
const vert=`
varying vec3 p;
varying vec3 n;
varying float beam;
attribute float outer;
void main(){
 p=(modelMatrix*vec4(position,1.)).xyz;
 n=normalize(mat3(modelMatrix)*normal);
 beam=outer;
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const frag=skyCode+`
varying vec3 p;
varying vec3 n;
varying float beam;
#include <packing>
uniform sampler2D uTeak,uFloor,uSwept,uOccluders;
uniform mat4 uShadowVP;
float sunVisibility(vec3 pos){
 vec3 s=(uShadowVP*vec4(pos,1.)).xyz;
 float inside=min(min(s.x,s.y),min(1.-s.x,1.-s.y));
 if(inside<.001||s.z<=0.||s.z>=1.)return 1.;
 float v=0.;
 // A small contact kernel expands into penumbra along the low sun vector.
 vec2 radius=vec2(.022/15.,.014/8.5);
 for(int i=0;i<12;i++){
  float j=float(i)+.5,a=j*2.39996323;
  vec2 uv=s.xy+vec2(cos(a),sin(a))*sqrt(j/12.)*radius;
  float d=unpackRGBAToDepth(textureLod(uOccluders,uv,0.));
  v+=smoothstep(.00011,.00135,s.z-d)*(1.-.39*smoothstep(.012,.098,s.z-d));
 }
 return 1.-.83*(v/12.)*smoothstep(.0,.086,inside);
}
uniform mat4 uFloorVP;
uniform vec4 uCar[2],uWheel[8],uBeam[2];
uniform float uReflect,uWidth,uPlate;
vec2 along(vec2 w,float yaw){float a=sin(yaw),b=cos(yaw);return vec2(w.x*b-w.y*a,w.x*a+w.y*b);}
float sqd(vec2 v){return dot(v,v);}
float seamWidth(float d,float w,float aa){return (1.-smoothstep(w-aa,w+aa,d))*min(1.,w/(aa+.000001)*3.5);}
float falloff(float d,float w){return exp(-abs(d)/w);}
float field(vec2 pos,float width,out float wash,out float swept){
 float x=pos.x,z=pos.y,t=uClock;
 float seam=max(0.,1.-abs(x*4.32-round(x*4.32))*14.);
 float pool=gtSat(.43*sin(.52*x+.19*z)+.46*sin(.94*x-.38*z)+.27*cos(.21*x+1.1*z));
 float depth=.000115+.00016*(1.+sin(.73*x-.22*z))+.00091*pool*pool+.00019*seam;
 wash=0.;
 if(z>126.&&z<247.&&t>3.60&&t<10.){
   float dz=z-178.-3.6*(t-5.32),range=exp(-gtSq(dz/26.));
   float a=t-3.73-(width-x)/17.8-.041*sin(z*.61)-.056*sin(z*.17);
   float pulse=smoothstep(-.05,.095,a)*(exp(-max(0.,a)*2.72)+.42*exp(-gtSq((a-.49)/.123))+.24*exp(-gtSq((a-.72)/.096)));
   wash=pulse*range*(1.+.102*sin(4.45*x-2.8*z+t*15.)+.111*cos(1.65*x+1.39*z+6.*t));
   depth+=.0096*wash;
 }
 swept=0.;
 if(z>16.&&z<520.)for(int j=0;j<4;++j){
  vec4 path=texture2D(uSwept,vec2((z*8.+.5)/4352.,(float(j)+.5)/4.));
  float age=t-path.g;
  if(age>=0.&&age<1.14){
   float dx=abs(x-path.r);
   swept=max(swept,path.a*exp(-4.*age)*(1.-smoothstep(.055,.235,dx)));
  }
 }
 return depth*(1.-.72*swept);
}
void main(){
 vec3 view=normalize(cameraPosition-p);
 float dist=length(cameraPosition-p);
 vec2 coords=p.xz;
 float X=coords.x,Z=coords.y;
 float wash,track;
 float depth=field(coords,beam,wash,track),wet=1.-exp(-depth/.00053);
 vec2 fp=vec2(max(.00003,fwidth(X)),max(.00003,fwidth(Z)));
 const float W=.231481481;
 float row=floor(X/W);
 float ix=fract(X/W);
 float start=gtHash(vec2(row,428.192))*6.9;
 float len=5.37+gtHash(vec2(row,76.291))*2.76;
 float col=floor((Z+start)/len);
 float iz=fract((Z+start)/len);
 float seed=gtHash(vec2(row,col)*vec2(.193,7.927)+9.511);
 vec2 grainUV=vec2((X+seed*4.12)/2.036,(Z+seed*21.)/8.6);
 vec2 derX=dFdx(coords)/vec2(2.036,8.6),derY=dFdy(coords)/vec2(2.036,8.6);
 vec3 grain=textureGrad(uTeak,grainUV,derX,derY).rgb;
 vec2 edgeD=min(vec2(ix,iz),1.-vec2(ix,iz))*vec2(W,len);
 vec2 aa=fp*.48;
 float crossSeam=seamWidth(edgeD.y,.0023,aa.y);
 float seal=max(seamWidth(edgeD.x,.0027,aa.x),crossSeam);
 float bevel=max(seamWidth(edgeD.x,.0046,aa.x),seamWidth(edgeD.y,.00425,aa.y));
 float edgeTrim=1.-smoothstep(.158,.164,beam-abs(X));
 vec2 ref=vec2(abs(ix-.5)*W-.059,edgeD.y-.041);
 float plug=length(ref),screw=seamWidth(plug,.008,max(aa.x,aa.y));
 float ring=seamWidth(abs(plug-.008),.00097,max(aa.x,aa.y));
 float split=seamWidth(abs(ref.y*cos(6.*seed)+ref.x*sin(seed*6.)),.00074,max(aa.x,aa.y))*screw;
 float resolved=1.-smoothstep(.085,.58,fp.x);
 float luma=.54+.78*grain.r+.18*(seed-.5)*resolved;
 vec3 albedo=mix(vec3(.225,.104,.041),vec3(.355,.18,.072),.46+(seed-.5)*.60*resolved)*luma;
 wet=mix(.52,wet,1.-smoothstep(.47,3.,max(fp.x,fp.y)));
 albedo*=mix(1.,.61,wet);
 albedo=mix(albedo,vec3(.203,.153,.094),screw);
 albedo=mix(albedo,vec3(.012,.009,.008),max(seal,max(ring,split)));
 albedo*=1.-.25*(bevel-seal);
 float stripe=1.-smoothstep(.002,.006,abs(beam-abs(X)-.146));
 albedo=mix(albedo,mix(vec3(.224,.125,.054),vec3(.018),stripe),edgeTrim);
 vec2 roll=texture2D(uTeak,coords/4.2+vec2(.008,-.003)*uClock).bb;
 vec2 rip=vec2(roll.x-.5,texture2D(uTeak,coords.yx/vec2(3.78,4.31)+uClock*.007).b-.5);
 vec2 ripple=rip*(.029+.047*wash+.014*wet);
 vec2 flow=coords*vec2(.224,.861)+vec2(uClock*.69,uClock*.13);
 ripple+=wash*.13*vec2(texture2D(uTeak,flow).b-.5,texture2D(uTeak,flow.yx).b-.5);
 ripple+=vec2(.012*(grain.g-.5),.0027*(grain.r-.5))*(1.-.74*wet);
 ripple.x+=.0014*(seed-.5);
 ripple+=.055*(bevel-seal)*sign(vec2(.5-ix,.5-iz))*vec2(1.,.46);
 if(uPlate>.5){
  vec2 local=along(coords-vec2(33.28,354.2),-.13962634);
  float groove=seamWidth(abs(fract(local.x/.237)-.5)*.237,.0025,aa.x);
  float stud=seamWidth(abs(fract(local.y*.5)-.5)*2.,.005,aa.y);
  albedo=mix(vec3(.137,.096,.068)*luma,vec3(.025,.026,.028),max(stud,groove));
  seal=groove*.77;wet*=.8;
 }
 vec3 N=normalize(n+vec3(ripple.x,0.,ripple.y));
 if(N.y<-.2)N=-N;
 vec3 R=reflect(-view,N);
 float nv=gtSat(dot(N,view)),nl=max(0.,dot(N,uSun));
 vec4 proj=uFloorVP*vec4(p,1.);
 vec2 screen=proj.xy/proj.w*.5+.5;
 float strength=.7+2.*(1.-wet);
 vec2 dr=ripple*vec2(.124,.44)*strength*(1.-easeInDummy);
 vec2 uv=screen+dr;
 float ready=uReflect*smoothstep(.0,.028,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
 vec3 reflections=textureLod(uFloor,clamp(uv,0.,1.),clamp(.15+1.72*(1.-wet)+.83*seal+min(dist/80.,1.7),.0,4.4)).rgb;
 vec3 horizon=mix(vec3(.045,.082,.123),vec3(.61,.396,.221),uDay);
 reflections=mix(horizon,reflections,ready);
 float occ=1.,sunOcc=1.,contact=1.,lanes=0.;
 vec3 spill=vec3(0.);
 for(int k=0;k<2;k++){
  vec3 body=uCar[k].xyz;
  float yaw=uCar[k].w;
  vec2 r=along(coords-body.xz,yaw);
  float dh=max(0.,body.y-p.y);
  float ao=exp(-max(0.,abs(r.x)-.73)*6.7-max(0.,abs(r.y)-1.71)*5.8);
  occ*=1.-ao*.915*exp(-dh*2.);
  for(int i=0;i<4;i++){
   vec4 q=uWheel[4*k+i];
   vec2 v=along(coords-q.xy,yaw);
   float shadow=exp(-sqd(max(abs(v)-vec2(.125,.105),0.)/vec2(.109,.211)));
   contact*=1.-shadow*q.w*.912;
  }
  float h=clamp((p.z-body.z)*uSun.y,.0,1.0+dh);
  vec2 castUV=along(coords+uSun.xz*h/max(.05,uSun.y)-body.xz,yaw);
  float roof=easeInDummy2;
  float sg=length(max(abs(castUV)-vec2(roof,1.75),0.));
  sunOcc*=1.-(1.-smoothstep(.0,.27+.59*h,sg))*smoothstep(-.31,.23,h-dh);
  float x=abs(r.x);
  float head=exp(-gtSq((x-.69)/(.15+.067*max(.0,r.y-2.))))*smoothstep(1.87,2.58,r.y)*exp(-max(.0,r.y-2.18)*.276);
  float tail=exp(-gtSq((x-.718)/.235))*smoothstep(1.93,2.43,-r.y)*exp(-max(.0,-r.y-2.15)*1.07);
  spill+=vec3(.64,.86,1.)*head*uBeam[k].x*.334+vec3(1.,.036,.009)*tail*uBeam[k].y*.45;
 }
 float actualShade=sunVisibility(p+.006*n);
 sunOcc=mix(sunOcc,actualShade,.83);
 float fres=.046+.83*pow(1.-nv,4.);
 float spec=clamp((.132+.731*wet+.069*grain.r)*fres+.027,.01,.912);
 spec=mix(spec,min(.71,fres+.14),edgeTrim);
 spec*=1.-.643*seal;
 vec3 base=albedo*((.335+.68*uDay)*vec3(.72,.86,1.)+vec3(1.,.586,.296)*(.23+uDay*.957)*(.27+nl*1.36)*sunOcc);
 float concentration=exp(-abs(R.x-uSun.x)*26.-abs(R.y-uSun.y)*15.)*max(.0,-R.z);
 float beamDot=pow(max(0.,dot(R,uSun)),195.);
 vec3 sun=vec3(1.,.537,.141)*(concentration*(.23+uDay*1.86)+beamDot*.334*(.21+uDay))*(.36+.8*wet);
 vec3 result=mix(base,reflections,spec)*(.27+.73*occ)+.28*spill;
 result+=(sun+spill)*(.56+spec)*sunOcc*(1.-.8*seal);
 result*=contact;
 float foam=smoothstep(.28,.85,wash)*(1.-track)*max(0.,.41+2.1*(rip.x+rip.y));
 result+=vec3(.22,.34,.326)*foam*(.38+.62*uDay);
 result=mix(result,vec3(.069,.128,.167)*(.46+uDay*.67),1.-exp(-dist*.00036));
 gl_FragColor=vec4(max(result,0.),1.);
}`.replace('easeInDummy2','mix(.983,.578,smoothstep(.32,.97,h-dh))').replace('easeInDummy','smoothstep(.13,.34,fp.y)');
function wheelTraces(frames){
 const w=4352,d=new Float32Array(w*4*4);
 for(let j=0;j<4;j++){
  let a=0;
  const wheel=i=>frames[i].cars[j>>1].wheels[j%2];
  for(let x=0;x<w;x++){
   let z=x/8;
   while(a<frames.length-2&&wheel(a+1).z<z)a++;
   const lo=wheel(a),hi=wheel(a+1),k=clamp((z-lo.z)/Math.max(.00001,hi.z-lo.z));
   d.set([mix(lo.x,hi.x,k),mix(frames[a].t,frames[a+1].t,k),0,z>=lo.z&&z<=hi.z?mix(lo.support,hi.support,k):0],4*(x+j*w))
  }
 }
 const t=new T.DataTexture(d,w,4,T.RGBAFormat,T.FloatType);t.magFilter=T.LinearFilter;t.minFilter=T.LinearFilter;t.needsUpdate=true;return t
}
function mainGeometry(){
 const stations=[];
 for(let z=0;z<2;z+=.025)stations.push(z);
 for(let i=8;i<=4160;i++){
  let z=i*.25;stations.push(z);
  if(z>=267&&z<280)for(let k=1;k<5;k++)stations.push(z+.05*k);
 }
 const width=new Float32Array(stations.length*23);
 const g=surface(22,stations.length-1,(u,v,i,j)=>{
  const z=stations[j],w=edge(z),r=lipRadius(z),side=i<11?-1:1;
  const a=Math.max(0,Math.abs(i-11)-1)*Math.PI/20;
  width[i+j*23]=w;
  return [side*(i===11?0:w-r+r*sin(a)),r*(cos(a)-1),z]
 },true);
 g.setAttribute('outer',new T.BufferAttribute(width,1));
 const n=g.getAttribute('normal');for(let i=0;i<width.length;i++){
  const x=i%23,k=Math.floor(i/23),r=lipRadius(stations[k]),a=r>0?Math.max(0,Math.abs(x-11)-1)*Math.PI/20:0;
  n.setXYZ(i,Math.sign(x-11)*sin(a),cos(a),0)
 }
 return g
}
function hatch(p,mat){
 const D=HATCH,{x,z,yaw,length:L,width:W}=D,dx=sin(yaw),dz=cos(yaw);
 const pos=(u,v,h=0)=>{
  const X=x+(u-.5)*W*dz+(v-1)*L*dx,Z=z-(u-.5)*W*dx+(v-1)*L*dz;
  return [X,Math.max(.0016,ramp(X,Z))+h,Z]
 };
 const g=surface(64,164,(u,v)=>pos(u,v),true);
 g.setAttribute('outer',new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(68),1));
 const h=mesh(p,g,mat);
 h.name='Tender hatch • driving face';
 const trim=group(p),alloy=metal(0x989488,.85,.278),edgeM=metal(0xc4a265,.84,.29),rubber=metal(0x111720,.106,.56),steel=metal(0x404048,.84,.265),lamp=lit(0xffbc65,3.9);
 for(let k=0;k<2;k++){
  patch(trim,steel,143,3,(u,v)=>{let a=pos(k,u);a[1]*=v;return a});
  for(let j=0;j<4;j++){
   const u=k===1?1-.0035*j:j*.0035;
   const pts=Array.from({length:95},(_,n)=>pos(u,n/94,.004));
   line(trim,[alloy,steel,rubber,edgeM][j],pts,j===0?.015:.007,107,7)
  }
  for(let j=0;j<34;j++){
   let a=pos(k?.982:.018,(j+.5)/34,.006);
   cylinder(trim,alloy,a,.021,.014,'y',12);cylinder(trim,rubber,[a[0],a[1]+.008,a[2]],.011,.004,'y',6)
  }
  for(let j=0;j<5;j++){
   const a=pos(k?.995:.005,.095+.2*j,.003),b=pos(k?.995:.005,.142+.2*j,.003);
   line(trim,lamp,[a,b],.009,4,7)
  }
 }
 patch(trim,steel,64,2,(u,v)=>{let a=pos(u,1);a[1]*=v;return a});
 for(let j=0;j<4;j++)line(trim,[alloy,rubber,steel,edgeM][j],[pos(0,1,-.04-j*.186),pos(1,1,-.04-j*.186)],.019,3,8);
 for(let j=0;j<12;j++)line(trim,alloy,[pos((j+.32)/12,1,-.22),pos((j+.32)/12,1,-.54)],.032,3,6);
 batch(trim)
}
export async function makeDeck(p,sky,frames,shadow){
 const map=await new T.TextureLoader().loadAsync(woodUrl);
 map.anisotropy=10;map.wrapS=map.wrapT=T.RepeatWrapping;
 const mirror=planar(V(0,1,0),V(),.007);
 const vecs=n=>Array.from({length:n},()=>new T.Vector4());
 const u={...sky,uOccluders:{value:null},uShadowVP:{value:shadow?.matrix??new T.Matrix4()},uTeak:{value:map},uFloor:{value:mirror.rt.texture},uSwept:{value:wheelTraces(frames)},uFloorVP:{value:mirror.matrix},uCar:{value:vecs(2)},uWheel:{value:vecs(8)},uBeam:{value:vecs(2)},uWidth:{value:1280},uReflect:{value:0}};
 const paint=(plate)=>new T.ShaderMaterial({uniforms:{...u,uPlate:{value:plate}},vertexShader:vert,fragmentShader:frag,side:T.DoubleSide});
 let deck=mesh(p,mainGeometry(),paint(0));deck.name='Laid teak • rolled shoulders';
 const lid=group(p);hatch(lid,paint(1));
 deck.onBeforeRender=()=>{u.uOccluders.value=shadow?.map?.texture??null};
 function update(s){
  for(let i=0;i<2;i++){
   const c=s.cars[i];u.uCar.value[i].set(c.x,c.y,c.z,c.yaw);
   u.uBeam.value[i].set(.14+Math.min(1,s.night*1.18),.14+Math.min(1,c.brake*2),0,0);
   c.wheels.forEach((w,j)=>u.uWheel.value[i*4+j].set(w.x,w.z,w.y,w.load>0?Math.min(1,w.load/1600):0))
  }
 }
 return {mirror,deck,lid,update,u}
}