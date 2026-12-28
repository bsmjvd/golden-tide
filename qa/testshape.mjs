import {DRIVERS,HATCH,run,minimize,show,short,SPEC} from './runner.mjs';
import fs from 'node:fs';
const ds=JSON.parse(fs.readFileSync('work/jump.json','utf8'));
const sub=ds.map((d,i)=>run(i,d,11.66));
const x=JSON.parse(fs.readFileSync('work/shape.json','utf8'));
for(let k=-.3;k<1.31;k+=.1){
 HATCH.power=2.34+k*(2.35+x[0]*.44-2.34);
 HATCH.shape=x.slice(1).map((s,i)=>k*s*.037/(i+1));
 let result=ds.map((d,i)=>{
 let a=run(i,d,13.55,[],sub[i]),q=a.release,l=a.land;
 return [q?.t,q?.vy,q?.wy,q?.pitchRate,l?.t-q?.t,l?.pitch,l?.roll,a.metrics.minClearance,a.afterY].map(v=>v?.toFixed(3)).join(' ')});
 console.log(k.toFixed(2),...result)
}
