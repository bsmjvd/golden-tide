import {build} from 'esbuild';
import fs from 'node:fs';
// Chromium emits 20 ms Opus packets including its lookahead. Count the last
// frame, trim the tail at the sample boundary and round WebM's 1 ms timebase.
const webmTiming={name:'webm-duration',setup(api){
 api.onLoad({filter:/webm-muxer\.mjs$/},({path})=>{
  let m=fs.readFileSync(path,'utf8');
  function sub(a,b){if(!m.includes(a))throw Error('Unexpected WebM library version');m=m.replace(a,b)}
  sub('new EBMLFloat64(__privateGet(this, _duration))','new EBMLFloat64(__privateGet(this, _options).filmMs ?? __privateGet(this, _duration))');
  sub('Math.floor(chunk.timestamp / 1e3)','Math.round(chunk.timestamp / 1e3)');
  sub('if (chunk.duration === void 0 && !chunk.additions) {',`const opt=__privateGet(this, _options);
  const pad=chunk.trackNumber===AUDIO_TRACK_NUMBER && opt.filmMs
    ? Math.round((chunk.timestamp+20000-opt.filmMs*1000-opt.preSkipUs)*1000) : 0;
  let padding;
  if(pad>0){padding=new Uint8Array(4);new DataView(padding.buffer).setUint32(0,pad,false)}
  if (!padding && chunk.duration === void 0 && !chunk.additions) {`);
  sub('chunk.additions ? { id: 30113','padding ? { id: 0x75a2, data: padding } : null, chunk.additions ? { id: 30113');
  sub('{ id: 131 /* TrackType */, data: AUDIO_TRACK_TYPE },',`{ id: 131, data: AUDIO_TRACK_TYPE },
       { id: 0x56AA, data: Math.round(__privateGet(this, _options).preSkipUs*1000) },
       { id: 0x56BB, data: 80000000 },`);
  return {contents:m,loader:'js'}
 })
}};
const cfg={plugins:[webmTiming],bundle:true,minify:true,legalComments:'none',write:false,platform:'browser',target:'chrome125',format:'iife',loader:{'.jpg':'dataurl','.csv':'text','.png':'dataurl','.webp':'dataurl'}};
let demo=process.argv.includes('--test');
let worker=(await build({...cfg,stdin:{contents:`import {synthesize} from './src/sound.mjs';onmessage=e=>{try{let {left,right}=synthesize(...e.data);postMessage({left,right},[left.buffer,right.buffer])}catch(err){postMessage({error:err.message})}}`,resolveDir:process.cwd()}})).outputFiles[0].text;
let bundle=(await build({...cfg,entryPoints:[demo?'qa/load.mjs':'src/app.mjs'],define:{GT_WORKER:JSON.stringify(worker)}})).outputFiles[0].text;
const licenses=['three','mp4-muxer','webm-muxer'].map(n=>n+'\n'+fs.readFileSync('node_modules/'+n+'/LICENSE','utf8')).join('\n');
let doc=demo?'<!doctype html><meta charset="utf-8"><style>*{margin:0;background:#000}</style><canvas></canvas><!--bundle-->':fs.readFileSync('src/page.html','utf8');
doc=doc.replace('<!--bundle-->',()=>'<script>'+bundle.replaceAll('</script','<\\/script')+'</script>\n<!--\n'+licenses+'\n-->');const path=demo?'work/test.html':'Golden-Tide-Opus56.html';fs.writeFileSync(path,doc);console.log(path,fs.statSync(path).size)