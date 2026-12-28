import {DRIVERS,HATCH,run,minimize,show,short} from './runner.mjs';
import fs from 'node:fs';
const arg=process.argv.slice(2);
const ds=structuredClone(DRIVERS);
if(arg[0]==='next')ds.splice(0,2,...JSON.parse(fs.readFileSync('work/jump.json','utf8')));
for(let id=0;id<2;id++){
 let d=ds[id];
 if(arg[0]!=='next'){
  const s=d.course,p=d.pace;
  s.splice(id?11:10,0,[9.54,id?-.167963636:-.168962963]);
  const a=s.find(q=>q[0]>11.5);a[1]=-.141;
  let idx=s.indexOf(a);s.splice(idx,0,[11.45,id?-.387:-.30]);s.splice(idx+2,0,[12.09,-.14]);
  const k=p.findIndex(v=>v[0]>9.4);p[k][1]+=id?1.2:0;p[k+1][1]+=id?1.7:-.35;p[k+2][1]=34.55;
 }
 if(!d.pace.find(k=>k[0]===9.55))d.pace.splice(9,0,[9.55,id?23.10678:22.9]);
 const orig=DRIVERS[id], anchor=(k,t)=>{let i=orig[k].findIndex(q=>q[0]>t),a=orig[k][i-1],b=orig[k][i];d[k].find(q=>q[0]===t)[1]=a[1]+(b[1]-a[1])*(t-a[0])/(b[0]-a[0])};
 anchor('course',9.54);anchor('pace',9.55);
 if(!d.course.find(n=>n[0]===10.0))d.course.splice(id?12:11,0,[10,id?-.36:-.342]);
 const ref=structuredClone(d);
 const params=[];
 for(let [i,[t,v]] of ref.course.entries())if(t>9.54&&t<12.4)params.push(['course',i,v,.065]);
 for(let [i,[t,v]] of ref.pace.entries())if(t>9.55&&t<12.5)params.push(['pace',i,v,1.55]);
 const set=x=>params.forEach(([key,j,v,h],i)=>d[key][j][1]=v+h*x[i]);
 function objective(x){
  set(x);const a=run(id,d,13.26,[10.72,11.88,12.055,12.21,12.28]),q=a.release;
  const [m,r,n,g,l]=a.seen,est=q||{x:55,z:359,t:13.6,speed:15,yaw:.5,wy:4,rollRate:1};
  return [(est.x-(id?34.82:31.18))/.19,(est.t-(id?12.375:12.34))/.008,(est.speed-(id?33.45:33.9))/.35,(est.yaw+.142)/.013,est.wy/.014,
    ((est.rollRate||0)+est.roll/.67)/.02,(Math.atan2(est.vx??.01,est.vz??15)+.142)/.019,Math.max(0,.56-a.margin)*8,
    (m.x-(id?51:46))/1.7,(m.z-311)/2,(r.yaw+.165)/.11,(n.ayaw)/.29,g.ayaw/.16,l.steer/.022,
    Math.max(0,a.metrics.bodySlip-.154)*12,((a.land?.t??14)-(id?13.115:13.046))/.009,(a.land?.roll??.3)/.013,(a.land?.pitch??.3)/.014,(Math.min(0,a.metrics.minClearance-.009))/.01, ...x.map(v=>v*.21)]
 }
 if(arg[0]!=='profile'){
  show(run(id,d));
  const fit=minimize(objective,params.map(()=>0),{n:21,log:arg.includes('log'),eps:.021,lim:1.5});
  set(fit.x);short('error',fit.e);console.log(JSON.stringify(d));show(run(id,d))
 }
}
if(arg[0]!=='profile')fs.writeFileSync('work/jump.json',JSON.stringify(ds));
