import {open} from './browser.mjs';
import fs from 'node:fs';
const {browser,page,go}=await open(640,360);
try{
 await page.context().setOffline(true);await go('Golden-Tide-Opus56.html');await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});
 for(let k of [0,1]){
  const data=await page.evaluate(k=>{
   const tri=[],c=studio.cars[k],s=k?-1:1;
   c.body.children[0].traverse(o=>{
    if(!o.isMesh)return;
    const p=o.geometry.attributes.position,t=o.geometry.index.array;
    for(let i=0;i<t.length;i+=3){
     let a=t[i],b=t[i+1],d=t[i+2];
     if(Math.max(p.getX(a)*s,p.getX(b)*s,p.getX(d)*s)<.636||Math.max(p.getY(a),p.getY(b),p.getY(d))<.64)continue;
     for(let j=0;j<3;j++){const n=t[i+j];tri.push(p.getX(n),p.getY(n),p.getZ(n))}
    }
   });
   return new Promise(res=>{let r=new FileReader();r.onload=()=>res(r.result.split(',')[1]);r.readAsDataURL(new Blob([new Float32Array(tri)]))})
  },k);
  fs.writeFileSync('work/bounds'+k+'.f32',Buffer.from(data,'base64'));console.log(k,data.length)
 }
}finally{await browser.close()}