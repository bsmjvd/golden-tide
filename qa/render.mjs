import {open} from './browser.mjs';import fs from 'node:fs';
const opt=process.argv.slice(2),w=+(process.env.WIDTH||960),h=w*9/16,b=await open(w,h),full=!!process.env.FULL;
try{
 await b.go(full?'Golden-Tide-Opus56.html':'work/test.html');
 await b.page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});
 console.log(await b.page.evaluate(()=>window.fail||window.studio?.dolphins?.events));
 for(let item of opt){
  let [f,mode='1',subject='0']=item.split('-');
  let r=await b.page.evaluate(({w,h,f,mode,subject})=>{let a=window.studio;a.rig.subject=+subject;a.draw(+f,w,h,+mode);let c=a.r.domElement;return c.toDataURL('image/png').split(',')[1]}, {w,h,f,mode,subject});
  fs.writeFileSync('work/f'+item+'.png',Buffer.from(r,'base64'));
  console.log(item)
 }
}finally{await b.browser.close()}