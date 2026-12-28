import {open} from './browser.mjs';
import fs from 'node:fs';
const {browser,page,go}=await open(960,540),first=+process.argv[2]||136,count=+process.argv[3]||18;
try{
 await page.context().setOffline(true);await go('Golden-Tide-Opus56.html');
 await page.waitForFunction(()=>window.ready||window.fail,undefined,{timeout:120000});
 const formats=await page.evaluate(async()=>{
  const a=await AudioEncoder.isConfigSupported({codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:192000});
  console.log('AAC',a.supported);
  let v={width:3840,height:2160,bitrate:65000000,framerate:60,avc:{format:'avc'}};
  for(let codec of ['avc1.640034','avc1.4d4034','avc1.420034','avc1.640033','avc1.640035']){
   let r=await VideoEncoder.isConfigSupported({...v,codec});console.log(codec,r.supported)
  }return tide.formats
 });console.log(formats.map(f=>f.ext));
 for(const format of formats){
  const data=await page.evaluate(async({first,count,format,streaming})=>{
   const pcm=await tide.pcm;
   const dataurl=blob=>new Promise(res=>{let r=new FileReader;r.onload=()=>res(r.result.split(',')[1]);r.readAsDataURL(blob)});
   let stream,root,h;
   let buffer=new Uint8Array(0),len=0,closed=false;
   if(streaming){
    stream={async write({type,data,position}){
     if(type!=='write'||closed)throw Error('Bad file write');
     let end=data.byteLength+position;
     if(end>buffer.length){let x=new Uint8Array(end+1048576);x.set(buffer);buffer=x}
     await new Promise(res=>setTimeout(res,3));
     buffer.set(data,position);len=Math.max(len,end)
    },async close(){closed=true}}
   }
   let {blob,bytes,frames}=await tide.encode({first,count,format,stream});
   if(streaming){if(!closed)throw Error('Not closed');blob=new Blob([buffer.subarray(0,len)])}
   const video=await dataurl(blob);
   return {video,bytes,frames,audio:await dataurl(new Blob([pcm.left.subarray(first*800,(first+count)*800)]))}
  },{first,count,format,streaming:process.argv.includes('--stream')});
  console.log(format.ext,data.bytes,data.frames);
  fs.writeFileSync('work/test.'+format.ext,Buffer.from(data.video,'base64'));fs.writeFileSync('work/reference.f32',Buffer.from(data.audio,'base64'))
 }
}finally{await browser.close()}
