import {open} from './browser.mjs';import fs from 'node:fs';
const b=await open(704,396),p=b.page;
try{
 await b.go('Golden-Tide-Opus56.html');await p.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});
 let images=await p.evaluate(()=>{
  const {c}=studio.rig;
  let list=[[64.45,1.12,274.46,38],[64.2,.56,274.34,36],[64.18,1.52,274.62,38],[63.87,1.03,274.27,38],[64.06,1.34,274.038,32],[64.365,1.61,274.02,40],[63.9,.39,271.45,42],[63.81,.91,271.45,39],[64.03,.76,274.11,40]];
  return list.map(([x,y,z,fov],i)=>{
   const a=cameras[645];a.eye=[x,y,z];a.vfov=fov;
   let point=c.position.clone().set(63.45,0,273),eye=c.position.set(x,y,z),fl=1080/Math.tan(fov*Math.PI/360);
   a.focus=point.distanceTo(eye);c.lookAt(point);c.rotateZ(-.08);
   let dir=point.sub(eye).normalize(),local=dir.clone().set(1309.70-1920,1080-1236.21,-fl).normalize().applyQuaternion(c.quaternion);
   a.q.copy(c.quaternion).premultiply(a.q.clone().setFromUnitVectors(local,dir));
   studio.draw(645,704,396,1);
   return studio.r.domElement.toDataURL().split(',')[1]
  })
 });
 images.forEach((s,i)=>fs.writeFileSync('work/a'+i+'.png',Buffer.from(s,'base64')));
}finally{await b.browser.close()}