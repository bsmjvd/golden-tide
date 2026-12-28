import {DRIVERS,HATCH,run,minimize,show,short,SPEC} from './runner.mjs';
import fs from 'node:fs';
const ds=JSON.parse(fs.readFileSync(process.argv[2]||'work/look.json','utf8'));
for(let i=0;i<2;i++){
 let d=ds[i],base=run(i,d,12.86);
 const idx=d.course.findIndex(q=>q[0]>13.16),idxp=d.pace.findIndex(q=>q[0]>13.16);
 d.course.splice(idx,3,[13.48,-.246],[14.1,-.465],[14.76,-.631],[15.27,-.532],[15.86,-.235],[16.305,-.026],[16.54,0],[17.21,0],[18.8,0]);
 d.pace.splice(idxp,4,[13.74,30.4],[14.8,22.9],[15.48,22.5],[16.34,23.65],[17.42,24.9],[18.8,26.4]);
 let adjust=[];for(let type of ['course','pace'])for(let [j,[t,v]] of d[type].entries())if(t>13.16&&t<18.8)adjust.push([type,j,v,type==='course'?.062:1.37]);
 const ts=[13.43,13.78,14.03,14.38,14.78,15.23,15.62,15.95,16.34,16.59,16.97,17.63,18.755];
 const target=[25.5,22.6,19.36,14,8.86,3.6,0.58,-1.02,-1.325,-1.325,-1.325,-1.325,-1.325];
 function f(x,pr=false){
  adjust.forEach(([type,j,v,scale],k)=>d[type][j][1]=v+x[k]*scale);
  const res=run(i,d,18.759,ts,base),a=res.seen;let out=x.map(v=>v*.25);
  for(let j=0;j<ts.length;j++){
   const c=a[j],tx=target[j]+i*(j<6?3.44:2.65),side=Math.abs(c.yaw-Math.atan2(c.vx,c.vz));
   out.push((c.x-tx)/(j<6?2.2:j<8?.7:.086),Math.max(0,side-.11)*15);
   if(j>=8)out.push(c.yaw/.015,c.ayaw/.065);
   if(pr)short(i,ts[j],c.x,c.z,c.speed,c.yaw,c.ayaw,side)
  }
  out.push((a[8].z-455)/.17,(a[12].z-515)/.055,(a[8].speed-23.65)/.48,Math.max(0,res.metrics.bodySlip-.115)*21,Math.max(0,res.metrics.maxSideAcceleration-12.2)*1.5);
  return out
 }
 let fit={x:adjust.map(()=>0),e:Infinity};for(let eps of [.035,.012,.004]){const cur=minimize(f,fit.x,{eps,n:24,reg:.055,lim:1.65});if(cur.e<fit.e)fit=cur}
 console.log('cost',fit.e);f(fit.x,true);
}
fs.writeFileSync('work/finaldrive.json',JSON.stringify(ds))
