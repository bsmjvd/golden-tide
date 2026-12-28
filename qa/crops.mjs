import fs from 'node:fs';
import {open} from './browser.mjs';
import assert from 'node:assert/strict';
const {browser,page,go}=await open(1280,720);
try{
 await page.context().setOffline(true);
 await go('Golden-Tide-Opus56.html');await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});
 assert.ok(await page.evaluate(()=>window.ready));
 const marks=JSON.parse(fs.readFileSync('qa/marks.json','utf8'));
 const check=await page.evaluate(marks=>{
  let maxError=0,frames=0;
  for(let [f,x,y,z,px,py] of marks){
   studio.draw(f,640,360,1);
   let c=studio.rig.c,v=c.position.clone().set(x,y,z).project(c);frames++;
   maxError=Math.max(maxError,Math.hypot((1+v.x)*1920-px,(1-v.y)*1080-py))
  }
  return {maxError,frames,renderer:studio.r.getContext().getParameter(studio.r.getContext().getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 },marks);
 console.log(check);assert.ok(check.maxError<.5);
 for(let f of (process.argv.length>2?process.argv.slice(2).map(Number):[0,142,165,351,470,645,940,1056,1269,1499])){
  let [image,info]=await page.evaluate(f=>{
   let a=studio;a.draw(f,3840,2160,1);let gl=a.r.getContext();gl.finish();
   return [a.r.domElement.toDataURL().split(',')[1],[gl.getError(),a.r.info.render.calls,a.r.info.render.triangles,a.r.info.memory.textures,a.r.info.memory.geometries]]
  },f);
  fs.writeFileSync('work/k'+f+'.png',Buffer.from(image,'base64'));console.log(f,...info);assert.equal(info[0],0)
 }
}finally{await browser.close()}