import {open} from './browser.mjs';import fs from 'node:fs';
const {browser,page,go}=await open(960,540);
try{
 await go('Golden-Tide-Opus56.html');await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:90000});
 const r=await page.evaluate(()=>{
  studio.draw(142,960,540,1);
  const {body,m}=studio.cars[0],cam=studio.rig.c;
  let P=cam.position.clone(),a=P.clone(),b=P.clone(),sun=studio.last.sun.clone().applyQuaternion(body.quaternion.clone().invert()),eye=body.worldToLocal(P.clone()),near=[],count=0;
  body.traverse(o=>{
   if(o.material!==m.lens)return;const g=o.geometry;
   for(let i=0;i<g.attributes.position.count;i++){
    a.fromBufferAttribute(g.attributes.position,i);
    if(a.x>0||a.z<1.7)continue;
    let dir=eye.clone().sub(a).normalize(),half=sun.clone().add(dir).normalize(),n=b.fromBufferAttribute(g.attributes.normal,i);
    if(n.dot(dir)<0)n.negate();let d=dir.clone().negate().reflect(n).dot(sun);
    if(d>.9986)count++;
    if(i>=g.attributes.position.count/2-29*97){
     const k=i-(g.attributes.position.count/2-29*97),u=(k%97)/96,v=Math.floor(k/97)/28;
     near.push([d,u,v,...a.toArray(),...n.toArray(),...half.toArray()])
    }
   }
  });
  let best=[...near].sort((a,b)=>b[0]-a[0])[0];return {count,best,pt:near[4*53+40],sun:sun.toArray(),eye:eye.toArray()}
 });
 console.log(JSON.stringify(r,(k,v)=>typeof v==='number'?+v.toFixed(4):v))
}finally{await browser.close()}