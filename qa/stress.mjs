import fs from 'node:fs';
import {open} from './browser.mjs';
import assert from 'node:assert/strict';
const {browser,page,go}=await open(864,486),errors=[];
page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text().slice(0,120))});
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.context().setOffline(true);
 const results=[];
 for(let i=0;i<2;i++){
  if(!i)await go('Golden-Tide-Opus56.html');else await page.reload();
  await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});assert.equal(await page.evaluate(()=>window.fail),undefined);
  let info=await page.evaluate(i=>{
   let a=studio,gl=a.r.getContext(),results={},memory=[];
   let seq=!i?[[470,3840],[0,640],[351,1920],[1013,3840],[470,3840],[0,960],[645,1280],[940,960],[142,3840],[1499,3840],[470,3840],[1013,720],[1056,3840],[0,1920],[351,3840],[645,3840],[470,1280]]:[[645,3840],[470,3840],[351,3840],[0,3840],[1056,3840]];
   for(let [f,w,mode=1] of seq){
    let s=a.draw(f,w,w*9/16,mode);gl.finish();let code=gl.getError();
    if(code)throw Error('GL '+code+' '+f+' '+w);
    const mem=a.r.info.memory;memory.push([mem.textures,mem.geometries]);
    let val=JSON.stringify(s.cars);
    if(results[f]&&val!==results[f])throw Error('divergent '+f);
    results[f]=val;
   }
   return {results,memory,count:seq.length};
  },i);results.push(info.results);console.log('Resize',info.count,'textures',Math.max(...info.memory.map(n=>n[0])),'geometries',Math.max(...info.memory.map(n=>n[1])));
 }
 for(let f in results[1])assert.equal(results[0][f],results[1][f]);
 assert.deepEqual(errors,[]);console.log('Cold seeks identical',Object.keys(results[1]));
}finally{await browser.close()}