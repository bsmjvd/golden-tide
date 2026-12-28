import {build} from 'esbuild';
import fs from 'node:fs';
import {open} from './browser.mjs';
let block='',list=[];
const type=process.argv[2]||'sky';
if(type==='sky'){
 list=[0,470,900,943,1499].map(f=>({f,to:[0,1.02,0],eye:[0,.25,7.5],vfov:30,hideFloor:true,w:1088,h:612}))
}else{
 block=fs.readFileSync('qa/'+type+'.inc','utf8');list=JSON.parse(fs.readFileSync('qa/'+type+'.json','utf8'));
}
let code=fs.readFileSync('qa/studio.mjs','utf8').replace('/*BUILD*/',block);
let bundle=await build({stdin:{contents:code,resolveDir:process.cwd()+'/qa',loader:'js'},bundle:true,write:false,format:'esm',target:'chrome125',loader:{'.jpg':'dataurl','.webp':'dataurl','.png':'dataurl','.glsl':'text'},legalComments:'none'});
let html='<!doctype html><meta charset="utf-8"><canvas></canvas><script type="module">'+bundle.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>';
const path='work/stand.html';fs.writeFileSync(path,html);
let b=await open();
try{
 await b.go(path);await b.page.waitForFunction(()=>window.ready,{},{timeout:30000});
 for(let [i,opt] of list.entries()){
  const name=opt.name||String(opt.f??i);
  if(process.argv[3]&&!process.argv.slice(3).includes(String(name)))continue;
  const img=await b.page.evaluate(opt=>window.frame(opt),opt);
  fs.writeFileSync('work/'+type+'-'+name+'.png',Buffer.from(img,'base64'));
 }
}finally{await b.browser.close()}