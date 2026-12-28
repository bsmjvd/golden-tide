import {DRIVERS,HATCH,run,minimize,show,short,SPEC} from './runner.mjs';
import fs from 'node:fs';
const ds=JSON.parse(fs.readFileSync('work/newjump.json','utf8'));
let d=ds[1],ref=structuredClone(d),p=SPEC[1];
const adjust=[];
for(let type of ['course','pace'])for(let [j,[t,v]] of d[type].entries())if(t>9.55&&t<12.4)adjust.push([type,j,v,type==='course'?.029:.63]);
let r0=73467;
const rand=()=> (r0=Math.imul(r0,1664525)+1013904223>>>0)/4294967296;
function evalx(x){
 adjust.forEach(([type,j,v,scale],k)=>d[type][j][1]=v+scale*x[k]);
 const a=run(1,d,13.42,[10.53,11.92,12.25,13.37]),q=a.release,l=a.land,m=a.metrics;
 if(!q||!l)return {e:1e6,x};
 const h=x.map(v=>v*.16).concat([(q.x-35)/.55,(q.t-12.385)/.013,(l.t-13.084)/.008,(l.pitch+.003)/.017,l.roll/.013,(q.speed-33.45)/.46,(q.yaw+.145)/.029,q.wy/.028,Math.min(0,m.minClearance-.011)/.003,Math.min(0,a.margin-.52)/.12, Math.max(0,m.maxLoad-103000)/9000,Math.max(0,m.bodySlip-.152)*25,Math.max(0,a.afterY-.052)*80,Math.max(0,Math.abs(a.seen[3].ayaw)-.49)*4]);
 const e=h.reduce((s,v)=>s+v*v,0);return {e,x,a}
}
let zero=adjust.map(()=>0),pop=[evalx(zero)];
for(let k=0;k<40;k++){
 let x=zero.map((v,i)=>(rand()-.5)*(i<7?2.2:1.4));pop.push(evalx(x))
}
let best=1e9;
for(let j=0;j<92;j++){
 pop.sort((a,b)=>a.e-b.e);pop.length=Math.min(pop.length,20);
 if(pop[0].e<best){best=pop[0].e;console.log(j,best);const s=evalx(pop[0].x);show(s.a);fs.writeFileSync('work/look.json',JSON.stringify(ds))}
 for(let i=0;i<29;i++){
 const src=pop[Math.floor(rand()**2*15)].x,a=pop[Math.floor(rand()*13)].x,b=pop[Math.floor(rand()*14)].x;
 let x=src.map((v,k)=>rand()<.42?v:v+(a[k]-b[k])*(.26+rand()*.63)+(rand()-.5)*.13*(1.03-j/92));
 pop.push(evalx(x))
 }
}