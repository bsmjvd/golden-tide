// Exercise real FileSystemWritableFileStream semantics without an OS chooser.
// Chromium disables OPFS on file URLs. This offline, intercepted test origin
// gives only the test harness an OPFS directory. No server or network access.
import {open} from './browser.mjs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
const {browser,page}=await open(864,486),errors=[];
try {
 const name='Golden-Tide-Opus56.html',entry='https://golden-tide.test/'+name;
 page.on('pageerror',e=>errors.push(e.message));
 await page.context().setOffline(true);
 await page.route('**/*',async route=>{
  if(route.request().url()===entry)return route.fulfill({path:resolve(name),contentType:'text/html; charset=utf-8'});
  if(route.request().url().endsWith('favicon.ico'))return route.fulfill({status:204});
  errors.push(route.request().url());return route.abort();
 });
 await page.goto(entry);await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});
 const stats=await page.evaluate(async()=>{
  if(window.fail)throw Error(window.fail);
  const root=await navigator.storage.getDirectory(),stats=[];
  for(let format of tide.formats){
   const h=await root.getFileHandle('end.'+format.ext,{create:true}),stream=await h.createWritable();
   const result=await tide.encode({first:1494,count:6,format,stream});
   const file=await h.getFile();
   const url=URL.createObjectURL(file),video=document.createElement('video');video.src=url;
   await new Promise((r,j)=>{video.onloadeddata=r;video.onerror=()=>j(Error('Video read-back failed'));video.load()});
   stats.push([format.ext,result.frames,file.size,video.duration,video.videoWidth,video.videoHeight]);
   video.removeAttribute('src');video.load();URL.revokeObjectURL(url);await root.removeEntry(h.name)
  }
  const handle=await root.getFileHandle('untouched.mp4',{create:true}),w=await handle.createWritable();
  await w.write('previous file');await w.close();
  window.showSaveFilePicker=async()=>handle;return stats
 });
 for(const [ext,n,bytes,d,w,h] of stats){assert.equal(n,6);assert.ok(bytes>10000&&Math.abs(d-.1)<.003&&w===3840&&h===2160,JSON.stringify([ext,n,bytes,d,w,h]))}
 console.log('stream read-back',stats);
 await page.click('#export');await page.click('#begin');
 await page.waitForFunction(()=>tide.busy&&document.getElementById('done').value>0);await page.click('#cancel');
 await page.waitForFunction(()=>!tide.busy);
 const after=await page.evaluate(async()=>{let root=await navigator.storage.getDirectory(),f=await root.getFileHandle('untouched.mp4');return (await f.getFile()).text()});
 assert.equal(after,'previous file');assert.deepEqual(errors,[]);console.log('Cancelling kept original file intact.');
} finally {await browser.close()}