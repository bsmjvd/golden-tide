import {DRIVERS,HATCH,run,minimize,show,short} from './runner.mjs';
import fs from 'node:fs';
const ds=JSON.parse(fs.readFileSync('work/jump.json','utf8'));
const sub=ds.map((d,i)=>run(i,d,11.685));
const base=structuredClone(HATCH);
function assign(x){
 HATCH.power=2.35+x[0]*.44;
 HATCH.shape=x.slice(1).map((q,i)=>q*.037/(i+1))
}
function slope(q){return .67/16*HATCH.power*q**(HATCH.power-1)+HATCH.shape.reduce((v,w,i)=>v+w*(2*q*Math.sin((i+1)*Math.PI*q)+q*q*(i+1)*Math.PI*Math.cos((i+1)*Math.PI*q))/16,0)}
function f(x,pr=false){
 assign(x);let obj=x.map(v=>v*.115);
 for(let i=0;i<=32;i++){const g=slope(i/32),g0=i?slope((i-1)/32):g;obj.push(Math.min(0,g)*480+Math.max(0,g-.118)*530,Math.max(0,Math.abs(g-g0)-.011)*280,(g0-g)*22)}
 for(let i=0;i<2;i++){
  let a=run(i,ds[i],13.41,[],sub[i]),{release:q,land:l,metrics:m,afterY}=a;
  if(pr)show(a);
  if(!q||!l){obj.push(...Array(7).fill(20));continue}
  obj.push((l.pitch-.002)/.007,l.roll/.009,(l.t-q.t-(i?.736:.728))/.017,Math.min(0,m.minClearance-.011)/.006,(m.maxLoad-62000)/16000,Math.max(0,afterY-.07)/.045,Math.max(0,m.bodySlip-.19)*9)
 }
 return obj
}
let best=1e9;const seeds=[[0,0,0,0,0,0],[.4,1,2,-1,1,.2],[-.25,0,1,2,-2,0],[0,1.52,1.22,-1.2,-.2,1.77],[1.1,1.4,0,0,0,1.5]];
if(fs.existsSync('work/shape.json'))seeds.unshift(JSON.parse(fs.readFileSync('work/shape.json','utf8')));
for(let x of seeds){
 let a=minimize(f,x,{n:22,eps:.045,lim:1.8});if(a.e>=best)continue;
 best=a.e;console.log(a.e,a.x);f(a.x,true);console.log(HATCH,Array.from({length:17},(_,i)=>+slope(i/16).toFixed(3)));
 fs.writeFileSync('work/shape.json',JSON.stringify(a.x))
}