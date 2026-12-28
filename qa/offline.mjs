import {open} from './browser.mjs';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const scratch=fs.mkdtempSync(join(tmpdir(),'Перевірка Golden Tide ')),filename='Golden-Tide-Opus56.html',isolated=join(scratch,filename);fs.copyFileSync(filename,isolated);
import assert from 'node:assert/strict';
const {browser,page,go}=await open(1280,720),failures=[],requests=[];
const key=async k=>{await page.keyboard.press(k);await settle()};
const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
const state=()=>page.evaluate(()=>[tide.frame,tide.playing,tide.muted,tide.busy,studio.rig.mode,studio.rig.subject]);
const capture=async name=>page.screenshot({path:'work/'+name+'.png'});
const snap=async f=>page.evaluate(f=>{
 const {r}=studio;studio.draw(f,960,540,1);const gl=r.getContext();gl.finish();
 let px=new Uint8Array(960*540*4);gl.readPixels(0,0,960,540,gl.RGBA,gl.UNSIGNED_BYTE,px);
 let h=2166136261;for(let n of px)h=Math.imul(h^n,16777619);
 // MSAA resolves on ANGLE can round ties one 8-bit step apart.
 window.reads??={};let prev=reads[f],maxDelta=0,changed=0;
 if(prev)for(let k=0;k<px.length;k++){let d=Math.abs(prev[k]-px[k]);maxDelta=Math.max(maxDelta,d);if(d>0)changed++}
 reads[f]=px;
 return [h,gl.getError(),maxDelta,changed,JSON.stringify(studio.last.cars)]
},f);
try{
 page.on('pageerror',e=>failures.push(e.message));page.on('console',m=>{if(m.type()==='error')failures.push(m.text().slice(0,200))});
 await page.context().setOffline(true);page.on('request',req=>{if(/^https?:/.test(req.url())||req.url().startsWith('file:')&&!req.url().endsWith(filename))requests.push(req.url())});
 await page.addInitScript(()=>{delete window.showSaveFilePicker});
 const t=Date.now();await go(isolated);
 await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});assert.equal(await page.evaluate(()=>window.fail),undefined);
 console.log('Startup',Date.now()-t,'ms',await state());
 assert.deepEqual(await state(),[0,false,false,false,1,0]);await capture('ui');
 assert.equal(await page.locator('html').getAttribute('lang'),'en');
 assert.equal(await page.locator('#camera option:checked').textContent(),'Director');
 assert.equal(await page.locator('#chapters option:checked').textContent(),'01  Duel');
 assert.equal(await page.locator('#seek').getAttribute('aria-valuetext'),'Frame 0');
 assert.ok(!/[\u0400-\u04FF]/u.test(await page.evaluate(()=>document.body.innerText+Array.from(document.querySelectorAll('[title],[aria-label]'),e=>e.title+' '+e.getAttribute('aria-label')).join(' '))));
 await key('i');assert.ok(await page.isVisible('#notes'));await capture('panel');
 assert.match(await page.textContent('#readout'),/Frame 0000.*Film 0\.000 s.*Action 0\.000 s/);
 assert.match(await page.textContent('#metrics'),/Front wheel loads, kN/);
 assert.match(await page.textContent('#cues'),/frame 351\.13/);
 assert.match(await page.textContent('#cameraKeys'),/4 Free Orbit/);
 assert.ok(await page.locator('#notes').evaluate(e=>e.scrollWidth<=e.clientWidth));
 await key('Escape');await key('s');await key('s');assert.equal(await page.evaluate(()=>tide.rate),.25);
 await key('Space');await page.waitForFunction(()=>tide.frame>=4);await key('i');assert.equal((await state())[1],false);await key('i');await page.waitForFunction(()=>tide.playing);await key('Space');
 await page.click('#timer');assert.equal(await page.evaluate(()=>tide.rate),1);
 console.log('speed, info and pause/resume OK');
 const pcm=await page.evaluate(async()=>{const x=await tide.pcm;return {sizes:[x.left.length,x.right.length],peaks:[x.left,x.right].map(ch=>ch.reduce((v,n)=>Math.max(v,Math.abs(n)),0)),formats:tide.formats.map(f=>[f.ext,f.video.codec,f.audio.codec])}});
 console.log(pcm);assert.deepEqual(pcm.sizes,[1200000,1200000]);assert.ok(Math.min(...pcm.peaks)>.1&&Math.max(...pcm.peaks)<1);
 await key('h');assert.ok(await page.isHidden('#rail'));await key('h');assert.ok(await page.isVisible('#brand'));
 await key('m');assert.ok((await state())[2]);await key('m');
 await key('Space');await page.waitForFunction(()=>tide.frame>2);await key('Space');assert.ok(!(await state())[1]);
 await key('r');await page.waitForFunction(()=>tide.playing&&tide.frame>0);await key('Space');
 await page.selectOption('#chapters','422');await key('Shift+ArrowRight');await key('ArrowLeft');assert.equal((await state())[0],481);await key('ArrowRight');await key('Shift+ArrowLeft');assert.equal((await state())[0],422);
 await key('f');await page.waitForFunction(()=>!!document.fullscreenElement);await key('f');await page.waitForFunction(()=>!document.fullscreenElement);
 await page.setViewportSize({width:948,height:809});await settle();
 let box=await page.locator('#gate').boundingBox();console.log('gate',box);assert.ok(Math.abs(box.width/box.height-16/9)<.001);
 await page.setViewportSize({width:960,height:540});await settle();
 await page.selectOption('#object',{index:1});
 await page.evaluate(()=>{let el=document.getElementById('seek');el.value=470;el.dispatchEvent(new Event('input'))});await settle();
 for(const mode of [2,3,4,5,6,7,8,9,0,1]){
  await key(''+mode);assert.deepEqual(await state(),[470,false,false,false,mode,1]);
  if(mode===4){
   const orbit=()=>page.evaluate(()=>({...studio.rig.orbit}));let a=await orbit();
   await page.mouse.move(485,264);await page.mouse.down();await page.mouse.move(535,289);await page.mouse.up();
   await page.mouse.down({button:'right'});await page.mouse.move(558,300);await page.mouse.up({button:'right'});await page.mouse.wheel(0,83);await settle();
   let b=await orbit();assert.ok(a.a!==b.a&&a.r!==b.r&&a.x!==b.x);
  }
 }
 console.log('keys, cameras, full screen and orbit OK');
 const hits=new Map();for(let f of [470,645,941,1013,1499,0,1013,470,645,941,1499,0]){
  let val=await snap(f);if(hits.has(f)){assert.equal(val[4],hits.get(f)[4]);if(val[2]>1)failures.push('changed image '+f+' max '+val[2])}
  assert.equal(val[1],0);hits.set(f,val)
 }
 console.log('replay',Object.fromEntries([...hits].map(([f,v])=>[f,v.slice(0,4)])));
 await page.evaluate(()=>tide.seek(470));await settle();let [dl]=await Promise.all([page.waitForEvent('download',{timeout:60000}),page.click('#shot')]);await dl.saveAs('work/capture.png');
 await page.waitForFunction(()=>!tide.busy);
 console.log('PNG',dl.suggestedFilename(),fs.statSync('work/capture.png').size);
 await key('9');await key('m');let before=await state();
 await page.click('#export');
 assert.equal(await page.textContent('#exportTitle'),'Export video');
 assert.match(await page.textContent('#message'),/one frame at a time/);
 await capture('export-panel');await page.click('#begin');
 await page.waitForFunction(()=>document.getElementById('done').value>0||!tide.busy,undefined,{timeout:60000});
 console.log('cancel',await page.textContent('#message'));await page.click('#cancel');await page.waitForFunction(()=>!tide.busy);
 assert.deepEqual(await state(),before);assert.ok(await page.isHidden('#output'));console.log('restored',before);
 await key('m');await key('Space');await page.waitForFunction(()=>tide.playing&&!tide.muted);await page.click('#export');await page.click('#begin');
 await page.waitForFunction(()=>tide.busy&&document.getElementById('done').value>0);let at=await state();
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!tide.busy);let after=await state();
 assert.ok(after[1]&&!after[2]&&after[0]>=at[0]&&after[4]===9);console.log('cancel while playing',at,after);await key('Space');
 await page.selectOption('#quality','1280');await settle();assert.equal(await page.locator('#screen').evaluate(c=>c.width),1280);
 await key('1');await page.evaluate(()=>tide.seek(1493));await key('Space');await page.waitForFunction(()=>!tide.playing);assert.equal((await state())[0],1499);
 console.log('errors',failures,'requests',requests);assert.deepEqual(requests,[]);assert.deepEqual(failures,[]);
}finally{await browser.close();fs.unlinkSync(isolated);fs.rmdirSync(scratch)}
