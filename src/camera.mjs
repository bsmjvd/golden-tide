import * as T from 'three';
import {V,mix,clamp,PI} from './geo.mjs';
import data from './Director-25s-60fps.csv';
export const cuts=[0,142,288,422,597,729,869,1013,1270];
export const cameras=data.trim().split(/\r?\n/).slice(1).map((s,i)=>{
 const a=s.split(',').map(Number);
 if(a.length!==16||!a.every(Number.isFinite)||a[0]!==i||a[1]!==cuts.filter(x=>x<=i).length)throw Error('Invalid camera data at frame '+i);
 const f=V(...a.slice(7,10)),u=V(...a.slice(10,13));
 const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(V().crossVectors(f,u),u,f.clone().negate())).normalize();
 return {eye:a.slice(4,7),forward:f.toArray(),up:u.toArray(),q,shot:a[1],f:i,t:a[3],vfov:a[13],focus:a[14],near:a[15]}
});
if(cameras.length!==1500||cameras.some((c,i)=>i&&c.t<=cameras[i-1].t))throw Error('The camera timeline has an invalid duration or frame order.');
export function director(c,f){
 const a=cameras[Math.floor(f)],b=cameras[Math.ceil(f)],k=a.shot===b.shot?f-a.f:0;
 c.position.fromArray(a.eye).lerp(V(...b.eye),k);
 c.quaternion.copy(a.q).slerp(b.q,k);
 c.near=mix(a.near,b.near,k);c.fov=mix(a.vfov,b.vfov,k);c.userData.focus=mix(a.focus,b.focus,k)
}
export function cameraRig(canvas){
 let c=new T.PerspectiveCamera(35,16/9,.035,19500);
 const orbit={a:.79,b:.247,r:6.4,x:0,y:.67,z:0};
 let last=null;
 canvas.addEventListener('pointerdown',e=>{last=[e.clientX,e.clientY,e.button||e.shiftKey];canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerup',()=>last=null);canvas.addEventListener('pointercancel',()=>last=null);
 canvas.addEventListener('pointermove',e=>{
  if(!last||rig.mode!==4)return;
  let [x,y,pan]=last,dx=e.clientX-x,dy=e.clientY-y;last=[e.clientX,e.clientY,pan];
  if(pan){let m=orbit.r/canvas.clientHeight;orbit.x-=dx*m*Math.cos(orbit.a);orbit.z+=dx*m*Math.sin(orbit.a);orbit.y+=dy*m}
  else {orbit.a-=dx*.006;orbit.b=clamp(orbit.b+dy*.005,-.48,1.547)}
  rig.onchange?.()
 });
 canvas.addEventListener('wheel',e=>{if(rig.mode===4){e.preventDefault();orbit.r=clamp(orbit.r*Math.exp(e.deltaY*.001),.24,1840);rig.onchange?.()}},{passive:false});
 function set(s,cars,mode=rig.mode){
  c.userData.aperture=.6;c.near=.035;c.up.set(0,1,0);c.far=19500;
  let car=s.cars[rig.subject],body=cars[rig.subject].body;
  const local=(x,y,z)=>V(x,y,z).applyQuaternion(body.quaternion).add(body.position);
  const at=(eye,dest,fov=42)=>{c.position.copy(eye);c.lookAt(dest);c.userData.focus=eye.distanceTo(dest);c.fov=fov};
  if(mode===1)director(c,s.f);
  if(mode===2)at(local(.34,1.86,-7.68),local(0,.58,1.68),35);
  if(mode===3)at(local(-.45,.398,2.29),local(-.4,1.06,18),68);
  if(mode===4){const o=orbit,r=o.r*Math.cos(o.b);at(local(o.x+r*Math.sin(o.a),o.y+o.r*Math.sin(o.b),o.z+r*Math.cos(o.a)),local(o.x,o.y,o.z),35)}
  if(mode===5)at(V(739,361,-155),V(0,14,524),50);
  if(mode===6){let eye=V(0,3,31);at(eye,eye.clone().addScaledVector(s.sun,550),13)}
  if(mode===7){let eye=local(...cars[rig.subject].cab.eye.toArray());at(eye,local(.32,.88,11),68);c.near=.016}
  if(mode===8)at(V(39.92,1.58,245.7),V(42.86,1.65,252),27);
  if(mode===9)at(local(2.07,.65,2.46),local(.692,.506,1.35),39);
  if(mode===0)at(V(48.63,-19.22,-45.32),V(38,-20.01,-38.5),43);
  c.updateProjectionMatrix();c.updateMatrixWorld();return c
 }
 const rig={c,set,mode:1,subject:0,orbit};return rig
}