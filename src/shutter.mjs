import * as T from 'three';
import {actionTime} from './clock.mjs';
// The opaque pass carries a class in its unused alpha channel. No extra draw
// or motion history is needed. Hidden surfaces cannot paint over bodywork.
export function wheelClass(m,fixed=false){
 const orig=m.onBeforeCompile,key=m.customProgramCacheKey();
 m.onBeforeCompile=function(sh,r){
  orig.call(this,sh,r);
  sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>',
   '#include <opaque_fragment>\n gl_FragColor.a='+(fixed?'.57;':'.08;'));
 };
 m.customProgramCacheKey=()=>key+(fixed?' / fixed':' / spinning')
}
export function shutterUniforms(){
 const array=()=>Array.from({length:8},()=>new T.Vector4());
 return {uHub:{value:array()},uAxis:{value:array()},uShutterVP:{value:new T.Matrix4()},uShutterBack:{value:new T.Matrix4()}}
}
const axis=new T.Vector3();
export function updateShutter(u,camera,s){
 u.uShutterVP.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
 u.uShutterBack.value.copy(u.uShutterVP.value).invert();
 const shutter=(actionTime(Math.min(1499,s.f+.5))-actionTime(Math.max(0,s.f-.5)))*.32/(Math.min(1499,s.f+.5)-Math.max(0,s.f-.5));
 for(let j=0;j<2;++j){
  const c=s.cars[j];
  for(let k=0;k<4;k++){
   const w=c.wheels[k],i=j*4+k,tilt=c.roll*.12,h=c.yaw+w.steer;
   axis.set(Math.cos(h)*Math.cos(tilt),Math.sin(tilt),-Math.sin(h)*Math.cos(tilt));
   u.uAxis.value[i].set(axis.x,axis.y,axis.z,0);
   u.uHub.value[i].set(w.x,w.y,w.z,Math.min(.63,Math.abs(w.omega)*shutter))
  }
 }
}
// Integrate the visible wheel at its own angular speed. Project rotation about
// its 3D axle through the active lens, including the oblique reflected lens.
export const shutterCode=`
uniform vec4 uHub[8],uAxis[8];
uniform mat4 uShutterVP,uShutterBack;
vec3 wheelExposure(sampler2D colors, sampler2D depth,vec2 uv,vec4 center){
 if(center.a>.91)return center.rgb;
 float z=textureLod(depth,uv,0.).x;
 vec4 v=uShutterBack*vec4(uv*2.-1.,z*2.-1.,1.);
 vec3 p=v.xyz/v.w;
 float best=.207;
 int index=-1;
 for(int i=0;i<8;i++){
  vec3 d=p-uHub[i].xyz;float ds=dot(d,d);
  if(ds<best){best=ds;index=i;}
 }
 if(index<0)return center.rgb;
 vec4 hub=uHub[index];
 vec3 axis=uAxis[index].xyz;
 vec3 base=hub.xyz+axis*dot(p-hub.xyz,axis);
 vec3 rad=p-base,tanV=cross(axis,rad);
 vec3 sum=center.rgb;float norm=1.;
 float stepAngle=hub.w/20.;
 bool fixedPart=abs(center.a-.57)<.085;
 for(int k=1;k<=10;k++){
  float a=stepAngle*float(k),weight=1.-.45*pow(float(k)*.1,2.);
  vec3 dir=rad*cos(a),slide=tanV*sin(a);
  for(int side=0;side<2;side++){
   vec4 pos=uShutterVP*vec4(base+dir+(side==0?slide:-slide),1.);
   vec2 st=pos.xy/pos.w*.5+.5;
   vec4 sampleColor=textureLod(colors,st,0.);
   float valid=1.-smoothstep(.70,.951,sampleColor.a);
   if(fixedPart)valid*=.41*(1.-smoothstep(.19,.52,sampleColor.a));
   sum+=mix(center.rgb,sampleColor.rgb,valid)*weight;norm+=weight;
  }
 }
 return mix(center.rgb,sum/norm,fixedPart?.8:.954);
}`;
