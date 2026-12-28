import {open} from './browser.mjs';
import fs from 'node:fs';
const {browser,page,go}=await open(960,540);
try{
 await page.context().setOffline(true);await go('Golden-Tide-Opus56.html');await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});
 const names={};
 for(let f of [0,470,645,941,1013,1499,0,1013,470,645,941,1499,0,0,645,645]){
  let s=await page.evaluate(f=>{studio.draw(f,960,540,1);return studio.r.domElement.toDataURL().split(',')[1]},f);
  let idx=names[f]=(names[f]||0)+1;fs.writeFileSync('work/repeat-'+f+'-'+idx+'.png',Buffer.from(s,'base64'));
 }
}finally{await browser.close()}
