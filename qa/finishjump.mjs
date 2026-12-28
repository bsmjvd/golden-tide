import {DRIVERS,HATCH,run,minimize,show,short,SPEC} from './runner.mjs';
import fs from 'node:fs';
const ds=JSON.parse(fs.readFileSync('work/newjump.json','utf8'));
for(let i of [1]){
 const d=ds[i],ref=structuredClone(d),p=SPEC[i],p0=p.aeroBalance;
 const adjust=[];
 for(let type of ['course','pace'])for(let [j,[t,v]] of d[type].entries())if(t>9.55&&t<12.4)adjust.push([type,j,v,type==='course'?.028:.91]);
 adjust.find(a=>a[0]==='pace'&&a[1]===10)[2]-=.38;
 const zero=[...adjust.map(q=>0),0];
 function f(x,pr=false){
  adjust.forEach(([type,j,v,scale],k)=>d[type][j][1]=v+scale*x[k]);
  p.aeroBalance=p0+x.at(-1)*.17;
  const a=run(i,d,13.4,[10.2,10.6,11.75,12.17,12.299,13.365]);
  if(pr)show(a);
  const q=a.release,l=a.land,m=a.metrics;
  if(!q||!l)return Array(zero.length+17).fill(456);
  return [...x.map(v=>v*.14),
   Math.max(0,Math.abs(p.aeroBalance-.69)-.64)*23,
   (q.x-(i?35:31.3))/.40,(q.t-(i?12.393:12.34))/.009,
   (l.t-(i?13.084:13.034))/.009,(l.pitch+.007)/.011,(l.roll-.002)/.012,
   (q.speed-(i?33.35:33.65))/.42,(q.yaw+.149)/.021,q.wy/.018,(Math.atan2(q.vx,q.vz)+.158)/.023,
   Math.min(0,m.minClearance-.011)/.003,Math.min(0,a.margin-.63)/.15,
   Math.max(0,m.maxLoad-100000)/13000,
   Math.max(0,m.bodySlip-.16)*16,Math.max(0,a.afterY-.052)*80,
   (Math.atan2(a.seen[4].vx,a.seen[4].vz)-a.seen[4].yaw)/.023,
   Math.max(0,Math.abs(a.seen[5].ayaw)-.59)*3]
 }
 let best={x:zero,e:Infinity};
 for(let eps of [.022,.011,.041,.003,.008]){
  let f0=minimize(f,best.x,{n:13,eps,reg:.2,lim:.9});
  if(f0.e<best.e){best=f0;console.log(i,eps,best.e);f(best.x,true)}
 }
 f(best.x,true);ds[i].aeroBalance=p.aeroBalance;
 fs.writeFileSync('work/purple.json',JSON.stringify(ds))
}