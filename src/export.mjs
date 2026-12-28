import * as MP4 from 'mp4-muxer';
import * as WebM from 'webm-muxer';
const W=3840,H=2160,rate=48000;
const stamp=f=>Math.round(1e6*f/60);
const tick=()=>new Promise(r=>setTimeout(r,0));
export function save(blob,name){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
export function png(canvas){
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not create the PNG file.')),'image/png'))
}
export async function formats(){
 if(typeof VideoEncoder==='undefined'||typeof AudioEncoder==='undefined')return [];
 const list=[];
 for(const mp4 of [true,false]){
  let audio={codec:mp4?'mp4a.40.2':'opus',sampleRate:rate,numberOfChannels:2,bitrate:192000};
  try{if(!(await AudioEncoder.isConfigSupported(audio)).supported)continue}catch{continue}
  for(const codec of (mp4?['avc1.640034','avc1.4d4034']:['vp09.00.51.08','vp09.00.52.08'])){
   const video={codec,width:W,height:H,displayWidth:W,displayHeight:H,framerate:60,bitrate:mp4?65000000:48000000,latencyMode:'quality',...(mp4?{avc:{format:'avc'}}:{})};
   try{if((await VideoEncoder.isConfigSupported(video)).supported){list.push({mp4,video,audio,ext:mp4?'mp4':'webm',title:mp4?'MP4 · H.264 + AAC':'WebM · VP9 + Opus'});break}}catch{}
  }
 }
 return list
}
export async function encode({world,format,pcm,first=0,count=1500,progress=()=>{},signal,stream}){
 const {mp4,video,audio,ext}=format,lib=mp4?MP4:WebM;
 if(count<1||first<0||count+first>1500)throw Error('The selected frames are outside the film.');
 // Keep disk back-pressure visible to the frame loop. A stream.write rejection
 // must reach the export dialog before the temporary output is committed.
 let writes=Promise.resolve(),queued=0,fault;
 const target=stream?new lib.StreamTarget({chunked:true,chunkSize:4194304,onData(data,position){
  const chunk=data.slice();
  queued++;
  writes=writes.then(()=>{if(!fault&&!signal?.aborted)return stream.write({type:'write',data:chunk,position})})
   .catch(e=>{fault=e}).finally(()=>{queued--})
 }}):new lib.ArrayBufferTarget();
 const mux=new lib.Muxer({target,video:{codec:mp4?'avc':'V_VP9',width:W,height:H,frameRate:60},audio:{codec:mp4?'aac':'A_OPUS',numberOfChannels:2,sampleRate:rate},firstTimestampBehavior:'offset',...(mp4?{fastStart:false}:{filmMs:count*1000/60,preSkipUs:6500})});
 const canvas=world.r.domElement,gl=world.r.getContext();
 const total=stamp(count),end=count*800;let bytes=0,frames=0,at=0,a0,packet=0;
 const fail=e=>{fault=e};function check(){
  if(signal?.aborted)throw new DOMException('Cancelled','AbortError');
  if(fault)throw fault;
  if(!stream&&bytes>380*1024*1024)throw Error('Export memory limit reached. Save directly to a file.');
  if(gl.isContextLost())throw Error('The WebGL context was lost.');
 }
 const ve=new VideoEncoder({error:fail,output(chunk,info){
   try{mux.addVideoChunk(chunk,info);frames++;bytes+=chunk.byteLength}catch(e){fail(e)}
 }});
 const ae=new AudioEncoder({error:fail,output(chunk,info){
   try{
    if(a0===undefined)a0=chunk.timestamp;
    const ts=mp4?chunk.timestamp-a0:packet++*20000;if(ts>=total+(mp4?0:6500))return;
    const dur=Math.min(chunk.duration??Math.round((mp4?1024:960)*1e6/rate),total-ts);
    if(mp4){
     let data=new Uint8Array(chunk.byteLength);chunk.copyTo(data);
     mux.addAudioChunkRaw(data,chunk.type,ts,dur,info);
    }else mux.addAudioChunk(chunk,info,ts);
    bytes+=chunk.byteLength;
   }catch(e){fail(e)}
 }});
 try{
  ae.configure(audio);ve.configure(video);
  for(let i=0;i<count;i++){
   check();
   while(ve.encodeQueueSize>3||ae.encodeQueueSize>7||queued>1){check();await new Promise(r=>setTimeout(r,5))}
   world.draw(first+i,W,H,1);gl.finish();check();
   let vf=new VideoFrame(canvas,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i),alpha:'discard'});
   try{ve.encode(vf,{keyFrame:i%120===0||[142,288,422,597,729,869,1013,1270].includes(i+first)})}finally{vf.close()}
   while(at<(i+1)*800&&at<end){
    const n=Math.min(end-at,mp4?1024:960),pos=first*800+at;
    const planes=new Float32Array(n*2);planes.set(pcm.left.subarray(pos,pos+n));planes.set(pcm.right.subarray(pos,pos+n),n);
    const raw=new AudioData({data:planes,format:'f32-planar',sampleRate:rate,numberOfChannels:2,numberOfFrames:n,timestamp:Math.round(at*1e6/rate)});
    try{ae.encode(raw)}finally{raw.close()}at+=n
   }
   progress(i+1,count);await tick()
  }
  if(!mp4){
   // Finish Opus lookahead before flushing. The container trims encoder padding.
   let pad=new AudioData({data:new Float32Array(1920),format:'f32-planar',sampleRate:rate,numberOfChannels:2,numberOfFrames:960,timestamp:total});
   try{ae.encode(pad)}finally{pad.close()}
  }
  await Promise.all([ve.flush(),ae.flush()]);check();
  if(frames!==count)throw Error('The encoder returned '+frames+' of '+count+' frames.');
  mux.finalize();
  if(stream){await writes;check();await stream.close();return {bytes,frames}}
  return {bytes,frames,blob:new Blob([target.buffer],{type:'video/'+ext})}
 }finally{if(ve.state!=='closed')ve.close();if(ae.state!=='closed')ae.close();if(stream)await writes}
}