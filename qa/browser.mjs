import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
export async function open(width=1280,height=720,opts={}){
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--no-first-run','--enable-webgl','--ignore-gpu-blocklist','--enable-gpu','--use-angle=d3d11','--force-high-performance-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding','--autoplay-policy=no-user-gesture-required',...(opts.args||[])]});
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,acceptDownloads:true});
 page.on('console',m=>{if(m.type()!=='debug')console.log(m.type(),m.text().slice(0,3600))});
 page.on('pageerror',m=>console.log('ERROR',m.message,String(m.stack).slice(0,2000)));
 page.on('crash',()=>console.log('CRASH'));
 return {browser,page,go:async(file)=>page.goto(pathToFileURL(resolve(file)).href,{waitUntil:'load',timeout:120000})}
}
if(process.argv[1].endsWith('browser.mjs')){
 const b=await open();await b.go("brief.txt");
 console.log(await b.page.evaluate(async()=>{let g=document.createElement('canvas').getContext('webgl2'),d=g?.getExtension('WEBGL_debug_renderer_info');return [navigator.userAgent,d&&g.getParameter(d.UNMASKED_RENDERER_WEBGL),!!g?.getExtension('EXT_color_buffer_float'),g?.getParameter(g.MAX_TEXTURE_SIZE),typeof VideoEncoder,typeof AudioEncoder,typeof showSaveFilePicker]}));await b.browser.close()
}