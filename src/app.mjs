import {buildWorld} from './world.mjs';
import {telemetry} from './telemetry.mjs';
import {cameras,cuts} from './camera.mjs';
import {formats,encode,png,save} from './export.mjs';
const $=k=>document.getElementById(k),canvas=$('screen'),wait=()=>new Promise(r=>setTimeout(r,0));
const icons={
 play:'<path fill="currentColor" stroke="none" d="M6 3.4v17.2L20 12Z"/>',pause:'<path stroke-width="4" d="M8 5v14M16 5v14"/>',
 restart:'<path d="M3 4v6h6M4 9a8.5 8.5 0 1 1 .6 8"/>',
 sound:'<path d="M3 9v6h4l6 5V4L7 9H3Zm13 0q3 3 0 6m3-9q6 6 0 12"/>',
 mute:'<path d="M3 9v6h4l6 5V4L7 9H3Zm14 1 5 5m0-5-5 5"/>',
 shot:'<path d="M2 7h5l2-3h6l2 3h5v13H2Z"/><circle cx="12" cy="13" r="4"/>',
 export:'<path d="M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5"/>',
 full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
 hide:'<path d="M3 3l18 18M9 5Q16 3 22 12l-3 4M6 7l-4 5q6 9 15 6M9 10q-1 5 5 5"/>'};
function icon(id,name=id,label=''){
 $(id).innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24">'+icons[name]+'</svg>'+label;$(id).setAttribute('aria-label',$(id).title)
}
for(let key of ['play','restart','sound','shot','export','full','hide'])icon(key,key,key==='export'?'<span class="extra">Export</span>':'');
const chapters=['Duel','Gold','White Water','In the Glass','One Tyre Out','The Run-Up','Black Sun','Open Ocean','Gold Returns'];
const modes=['Waterline','Director','Chase','Bumper','Free Orbit','Yacht','Eclipse','Driver','Glass','Car Detail'];
const pad=n=>String(n).padStart(2,'0');
chapters.forEach((s,i)=>{$('chapters').add(new Option(pad(i+1)+'  '+s,cuts[i]));if(i){const el=document.createElement('span');el.style.left=100*cuts[i]/1499+'%';$('track').append(el)}});
for(let i=1;i<=10;i++)$('camera').add(new Option(modes[i%10],i%10));
$('cameraKeys').innerHTML=Array.from($('camera').options,o=>'<span><kbd>'+o.value+'</kbd> '+o.text+'</span>').join('');
let timer,world,fmt=[],pending,pcm,ctx,src,gain,buffer,muted=false,playing=false,busy=false,frame=0,rate=1,origin=0,raf=0,dirty=true,abort,booted=false;
function tip(s,ms=3200){$('tip').textContent=s;$('tip').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('tip').hidden=true,ms)}
function fail(e){console.error(e);window.fail=String(e.message||e);$('boot').hidden=false;$('loading').textContent='Scene error\n'+window.fail;$('progress').hidden=true}
function synth(){
 const url=URL.createObjectURL(new Blob([GT_WORKER],{type:'text/javascript'})),worker=new Worker(url);
 return new Promise((resolve,reject)=>{
  worker.onmessage=e=>e.data.error?reject(Error(e.data.error)):resolve(e.data);
  worker.onerror=e=>reject(Error(e.message||'Audio engine error'));
  worker.postMessage([world.sim.frames,world.sim.events,cameras.map(({eye,forward,up,shot})=>({eye,forward,up,shot})),world.dolphins.events])
 }).finally(()=>{worker.terminate();URL.revokeObjectURL(url)})
}
function audioInit(){
 if(!ctx){ctx=new AudioContext({sampleRate:48000});gain=ctx.createGain();gain.connect(ctx.destination);gain.gain.value=muted?0:1}
 if(ctx.state==='suspended')ctx.resume().catch(()=>tip('Allow audio in your browser.'))
}
function silence(){if(src){try{src.stop()}catch{}src.disconnect();src=null}}
function audioStart(){
 silence();if(!ctx||!pcm||!playing||muted||busy)return;
 if(!buffer){buffer=ctx.createBuffer(2,1200000,48000);buffer.copyToChannel(pcm.left,0);buffer.copyToChannel(pcm.right,1)}
 let t=Math.max(0,(performance.now()-origin)*.001*rate);
 if(t<25){src=ctx.createBufferSource();src.buffer=buffer;src.playbackRate.value=rate;src.connect(gain);src.start(0,t)}
}
function updateUI(){
 const i=Math.floor(frame),ms=Math.floor(i/60*1000);
 $('seek').value=i;$('seek').style.setProperty('--pos',i/1499*100+'%');
 $('seek').setAttribute('aria-valuetext','Frame '+i);
 $('timer').innerHTML='00:'+pad(Math.floor(ms/1000))+'.'+String(ms%1000).padStart(3,'0')+(rate===1?' <small>/ 25 s</small>':rate===.5?' <b>½×</b>':' <b>¼×</b>');
 $('chapters').selectedIndex=cameras[i].shot-1;
}
function show(){
 let w=Number($('quality').value)||Math.min(1920,Math.max(640,16*Math.round($('gate').clientWidth*devicePixelRatio/16)));
 world.draw(frame,w,w*9/16);updateUI();dirty=false
}
function tick(){
 raf=0;if(busy||!booted)return;
 try{
  if(playing){
   const index=(performance.now()-origin)*.06*rate;
   if(index>=1500){frame=1499;playing=false;silence();icon('play')}
   else frame=Math.min(index,1499);
   dirty=true
  }
  if(dirty)show();
  if(playing)raf=requestAnimationFrame(tick)
 }catch(e){playing=false;silence();fail(e)}
}
function invalidate(){dirty=true;if(!raf&&!busy&&booted)raf=requestAnimationFrame(tick)}
function play(value){
 if(busy||!booted)return;
 playing=value;
 if(playing){if(frame>=1499)frame=0;origin=performance.now()-frame/(.06*rate);audioStart()}
 else{silence();frame=Math.floor(frame)}
 icon('play',playing?'pause':'play');invalidate()
}
function seek(f,keep=playing){
 if(busy)return;
 frame=Math.min(1499,Math.max(0,Math.round(f)));if(keep&&frame<1499){origin=performance.now()-frame/(.06*rate);audioStart()}else if(playing)play(false);
 invalidate()
}
function camera(mode){
 if(busy)return;
 $('camera').value=String(mode);world.rig.mode=+mode;
 document.body.classList.toggle('orbit',mode===4);
 if(mode===4)tip('Drag to orbit · Shift-drag to pan · Scroll to zoom');
 invalidate()
}
function toggleSound(){
 audioInit();muted=!muted;gain.gain.value=muted?0:1;if(muted)silence();else audioStart();icon('sound',muted?'mute':'sound')
}
async function fullscreen(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{tip('Full screen is unavailable.')}
}
function hold(){
 const was={playing,frame};busy=true;playing=false;silence();
 return ()=>{busy=false;frame=was.frame;playing=was.playing;origin=performance.now()-frame/(.06*rate);show();if(playing){audioStart();invalidate()}}
}
async function shot(){
 if(busy)return;const restore=hold();try{
  tip('Preparing 4K frame…',15000);await wait();world.draw(Math.floor(frame),3840,2160);world.r.getContext().finish();
  save(await png(canvas),'Golden-Tide-'+String(Math.floor(frame)).padStart(4,'0')+'.png');tip('4K frame saved')
 }catch(e){tip(e.message,5500)}finally{restore()}
}
const dialog=$('output');
function openExport(){
 if(busy)return;
 $('codec').hidden=!fmt.length;$('begin').disabled=!fmt.length;
 $('message').textContent=fmt.length?'The video renders one frame at a time. Keep this tab open until the export finishes.':'This browser cannot encode 4K video with audio. Open the file in Chrome or Edge on a desktop computer.';
 dialog.showModal()
}
function cancel(){if(abort){abort.abort();$('message').textContent='Cancelling…'}else dialog.close()}
async function exportMovie(){
 if(busy||!fmt.length)return;
 const format=fmt[$('codec').selectedIndex],name='Golden-Tide-Opus56.'+format.ext;
 const restore=hold();abort=new AbortController();let stream;
 $('begin').disabled=$('codec').disabled=true;$('cancel').textContent='Cancel';$('done').hidden=false;$('done').value=0;
 try{
  if('showSaveFilePicker' in window){
   try{
    const h=await showSaveFilePicker({suggestedName:name,types:[{description:format.title,accept:{['video/'+format.ext]:['.'+format.ext]}}]});stream=await h.createWritable()
   }catch(e){if(e.name!=='SecurityError'&&e.name!=='NotAllowedError')throw e}
  }
  $('message').textContent='Preparing audio…';
  if(!pcm)await pending;
  if(!pcm)throw Error('Could not prepare the audio track.');
  const result=await encode({world,format,pcm,stream,signal:abort.signal,progress:(i,n)=>{$('done').value=i;$('message').textContent='Frame '+i+' / '+n+' · '+Math.floor(100*i/n)+'%'}});
  if(result.blob)save(result.blob,name);dialog.close();tip('Export complete')
 }catch(e){
  if(stream)try{await stream.abort()}catch{}
  if(e.name==='AbortError'){dialog.close();tip('Export cancelled')}else $('message').textContent='Export failed. '+e.message
 }finally{
  abort=null;$('begin').disabled=$('codec').disabled=$('done').hidden=false;$('done').hidden=true;$('cancel').textContent='Close';restore()
 }
}
function slow(){
 if(busy)return;
 rate=rate===1?.5:rate===.5?.25:1;
 if(playing){origin=performance.now()-frame/(.06*rate);audioStart()}
 updateUI();tip('Playback speed · '+(rate===1?'1×':rate===.5?'½×':'¼×'),1300)
}
const notes=$('notes');
function info(){
 if(busy)return;
 if(notes.open){notes.close();return}
 const resume=playing;
 if(resume)play(false);
 telemetry(world,Math.floor(frame));notes.scrollTop=0;
 notes.onclose=()=>{if(resume)play(true)};
 notes.showModal()
}
function controls(){
 $('brand').onclick=info;$('closeNotes').onclick=()=>notes.close();$('timer').onclick=slow;
 world.rig.onchange=invalidate;
 $('play').onclick=()=>{audioInit();play(!playing)};
 $('restart').onclick=()=>{audioInit();seek(0);play(true)};
 $('camera').onchange=e=>camera(+e.target.value);
 $('object').onchange=e=>{world.rig.subject=e.target.selectedIndex;invalidate()};
 $('chapters').onchange=e=>seek(+e.target.value);
 $('seek').oninput=e=>seek(+e.target.value,false);$('quality').onchange=invalidate;
 $('hide').onclick=()=>document.body.classList.toggle('hidden');$('sound').onclick=toggleSound;
 $('full').onclick=fullscreen;$('shot').onclick=shot;$('export').onclick=openExport;
 $('begin').onclick=exportMovie;$('cancel').onclick=cancel;dialog.oncancel=e=>{e.preventDefault();cancel()};
 for(let el of document.querySelectorAll('select'))el.addEventListener('change',()=>el.blur());
 addEventListener('keydown',e=>{
  if(busy||dialog.open||e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==='SELECT')return;
  const key=e.code;
  if(key==='KeyI'&&!e.repeat){e.preventDefault();info();return}
  if(notes.open)return;
  if(key==='KeyS'&&!e.repeat)slow();
  else if(key==='Space'&&!e.repeat){audioInit();play(!playing)}
  else if(key==='KeyH'&&!e.repeat)$('hide').click();
  else if(key==='ArrowLeft'||key==='ArrowRight')seek(Math.floor(frame)+(key==='ArrowLeft'?-1:1)*(e.shiftKey?60:1),false);
  else if(key==='KeyM'&&!e.repeat)toggleSound();
  else if(key==='KeyF'&&!e.repeat)fullscreen();
  else if(key==='KeyR'&&!e.repeat)$('restart').click();
  else if(/^Digit[0-9]$/.test(key))camera(+key.at(-1));else return;
  e.preventDefault()
 });
 addEventListener('resize',invalidate);canvas.addEventListener('dblclick',fullscreen);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();abort?.abort();fail(Error('The graphics context was lost. Reload the page.'))})
}
async function startup(){
 let progress=async(n,t)=>{$('progress').value=n;$('loading').textContent=t+' · '+n+'%';await wait()};
 world=await buildWorld(canvas,progress);
 pending=synth().then(p=>{pcm=p;audioStart();return p}).catch(e=>{console.error(e);tip('Could not generate audio. '+e.message,9000)});
 await progress(86,'Rendering the first frame');
 controls();show();world.r.getContext().finish();await progress(97,'Checking available codecs');
 fmt=await formats();for(let v of fmt)$('codec').add(new Option(v.title,v.ext));
 window.studio=world;window.cameras=cameras;
 window.tide={get frame(){return frame},get rate(){return rate},get busy(){return busy},get playing(){return playing},get muted(){return muted},seek,play,camera,formats:fmt,pcm:pending,encode:async opts=>encode({world,pcm:await pending,format:fmt[0],...opts})};
 booted=true;$('boot').hidden=true;window.ready=true
}
startup().catch(fail)