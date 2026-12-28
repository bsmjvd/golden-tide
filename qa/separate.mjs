import {run,minimize,simulate,short} from './runner.mjs';
import fs from 'node:fs';import {times} from '../src/clock.mjs';
const ds=JSON.parse(fs.readFileSync('work/finaldrive.json'));
const ts=[13.31,13.47,13.62,13.82,14,14.14,14.28,14.45,14.61,14.76,14.91,15.06,15.21,15.36,15.51,15.66,15.81,15.98,16.17,16.34,16.55,16.89,17.25,18.0,18.755];
const gold=run(0,ds[0],18.759,ts),d=ds[1],base=run(1,d,12.86),vars=[];
for(let k of ['course','pace'])for(let [j,[t,v]] of d[k].entries())if(t>=13.48&&t<18.8)vars.push([k,j,v,k==='course'?.052:1.12]);
function f(x,pr=false){
 vars.forEach(([k,j,v,a],i)=>d[k][j][1]=v+x[i]*a);
 const r=run(1,d,18.759,ts,base),obj=x.map(v=>v*.41);
 for(let [j,c] of r.seen.entries()){
  const g=gold.seen[j],dx=c.x-g.x,dz=c.z-g.z,a=.5*(c.yaw+g.yaw),s=dx*Math.cos(a)-dz*Math.sin(a),along=dx*Math.sin(a)+dz*Math.cos(a),da=Math.abs(c.yaw-g.yaw),gap=s-2.13-2.2*da;
  if(pr)short(ts[j],s,along,da,gap)
  obj.push(Math.min(0,gap-.265)*41,(s-(j<18?2.93:2.65))/(j<18?.51:.135),along/(j<18?1.95:.21),Math.max(0,da-.047)*22,Math.max(0,Math.abs(c.yaw-Math.atan2(c.vx,c.vz))-.124)*21);
  if(j>=19)obj.push(c.yaw/.015,c.ayaw/.064)
 }
 obj.push((r.seen.at(-1).z-515)/.065,Math.max(0,r.metrics.bodySlip-.18)*20,Math.max(0,r.afterY-.054)*113);
 return obj
}
let b={e:Infinity,x:vars.map(()=>0)};
for(let eps of [.017,.041,.008,.003]){let a=minimize(f,b.x,{n:20,eps,lim:1.25,reg:.092});if(a.e<b.e){b=a;f(a.x);let rr=simulate(times,{drivers:ds});console.log('energy',a.e,'impacts',rr.audit.impacts.length,'minimum gap',rr.audit.minimumGap);fs.writeFileSync('work/sep.json',JSON.stringify(ds))}}
f(b.x,true)