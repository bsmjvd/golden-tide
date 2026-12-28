import {DRIVERS,HATCH,run,minimize,show,short,SPEC} from './runner.mjs';
import fs from 'node:fs';
const ds=JSON.parse(fs.readFileSync('work/look.json','utf8'));
const sub=run(1,ds[1],11.61);
function f(x,pr=false){
 HATCH.camber=x.map((v,i)=>.021*v/(i+1));
 let a=run(1,ds[1],13.44,[],sub),{release:q,land:l,metrics:m,afterY}=a;
 if(pr)show(a);
 let obj=x.map(v=>v*.25);
 for(let i=0;i<=32;i++){
  const t=i/32;
  let u=HATCH.camber.reduce((a,b,i)=>a+b*t*t*Math.sin((i+1)*Math.PI*t),0);
  obj.push(u*5,Math.max(0,Math.abs(u)-.028)*225);
 }
 if(!q||!l){obj.push(...Array(10).fill(100));return obj}
 obj.push((l.pitch+.004)/.011,l.roll/.012,(q.t-12.369)/.011,(l.t-13.086)/.006,Math.min(0,m.minClearance-.009)/.004,(m.maxLoad-82000)/23000,Math.max(0,afterY-.05)/.022,q.wy/.04,Math.max(0,m.bodySlip-.125)*8,(q.yaw+.159)/.044)
 return obj
}
let best={x:[0,0,0,0,0],e:Infinity};
for(let eps of [.125,.031,.20,.015,.045]){
 let a=minimize(f,best.x,{n:23,eps,lim:1.8,reg:.1});if(a.e>best.e)continue;
 best=a;console.log(a.e);f(a.x,true);console.log(HATCH.camber);
 fs.writeFileSync('work/camber.json',JSON.stringify(HATCH.camber))
}